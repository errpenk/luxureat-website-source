<?php
// Isolated filesystem and concurrent PHP requests; no WordPress server or mail transport.
$root = $argv[2] ?? sys_get_temp_dir() . '/lux-runtime-test-' . getmypid();
define('ABSPATH', $root . '/');
define('WP_CONTENT_DIR', $root . '/wp-content');
$options = array(); $hooks = array();
class WP_Error { public function __construct(public $code, public $message = '') {} }
function is_wp_error($value) { return $value instanceof WP_Error; }
function untrailingslashit($value) { return rtrim($value, '/'); }
function trailingslashit($value) { return untrailingslashit($value) . '/'; }
function get_template_directory() { return WP_CONTENT_DIR . '/themes/luxureat-wordpress-theme'; }
function wp_generate_uuid4() { return bin2hex(random_bytes(8)); }
function add_filter($hook, $callback, $priority = 10, $args = 1) { $GLOBALS['hooks'][$hook][] = $callback; }
function add_action($hook, $callback, $priority = 10, $args = 1) { add_filter($hook, $callback, $priority, $args); }
function remove_all_actions($hook) { unset($GLOBALS['hooks'][$hook]); }
function get_option($key) { return $GLOBALS['options'][$key] ?? false; }
function update_option($key, $value, $autoload = null) { $GLOBALS['options'][$key] = $value; }
function wp_mail() { throw new Exception('Mail must never be called.'); }
class TestDatabase {
    public $prefix = 'test_'; public $version = '5.5.68';
    public function db_version() { return $this->version; }
}
$wpdb = new TestDatabase();
class TestFilesystem {
    public $method = 'direct';
    public function delete($path, $recursive = false) {
        if (is_dir($path)) { foreach (scandir($path) as $name) if ($name !== '.' && $name !== '..') $this->delete($path . '/' . $name, true); rmdir($path); }
        elseif (file_exists($path)) unlink($path);
    }
}
$wp_filesystem = new TestFilesystem();
function check($condition, $message) { if (!$condition) throw new Exception($message); }
function theme_files($directory, $version) {
    mkdir($directory, 0755, true);
    foreach (array('style.css', 'functions.php', 'routes.php', 'index.php', 'content-runtime.php') as $file) file_put_contents($directory . '/' . $file, '<?php return ' . var_export($version, true) . ';');
}
if (($argv[1] ?? '') === 'reader') {
    file_put_contents($root . '/reader-started', '1');
    require __DIR__ . '/../integrations/runtime-stability/luxureat-runtime-stability.php';
    file_put_contents($root . '/reader-ready', '1');
    usleep((int)($argv[3] ?? 0));
    file_put_contents($root . '/reader-result', require get_template_directory() . '/routes.php');
    exit;
}
function reader($root, $delay) {
    foreach (array('reader-started', 'reader-ready', 'reader-result') as $name) @unlink($root . '/' . $name);
    $pipes = array();
    return proc_open(array(PHP_BINARY, __FILE__, 'reader', $root, (string)$delay), array(0 => array('pipe', 'r'), 1 => array('pipe', 'w'), 2 => array('file', $root . '/child-errors', 'a')), $pipes);
}
function wait_file($path) {
    $deadline = microtime(true) + 4;
    while (!file_exists($path)) { check(microtime(true) < $deadline, 'Reader did not reach checkpoint: ' . $path); usleep(10000); clearstatcache(true); }
}
try {
    mkdir(WP_CONTENT_DIR . '/upgrade', 0755, true);
    theme_files(get_template_directory(), 'old');
    file_put_contents(WP_CONTENT_DIR . '/untouched-data', 'keep');
    require __DIR__ . '/../integrations/runtime-stability/luxureat-runtime-stability.php';
    $original = array('destination' => get_template_directory(), 'clear_destination' => true, 'hook_extra' => array('type' => 'theme', 'action' => 'install'));
    $unrelated = $original; $unrelated['hook_extra']['type'] = 'plugin';
    check(luxureat_runtime_stage_theme($unrelated) === $unrelated, 'Other package types must be untouched');
    $unrelated = $original; $unrelated['destination'] .= '-other';
    check(luxureat_runtime_stage_theme($unrelated) === $unrelated, 'Other themes must be untouched');
    $staged = luxureat_runtime_stage_theme($original); $extra = $staged['hook_extra']; $stage = $staged['destination'];
    check(!$staged['clear_destination'] && $stage !== $original['destination'], 'Never clear the live directory');
    check(luxureat_runtime_check_staging(true, $extra) === true, 'Direct filesystem accepted');
    $wp_filesystem->method = 'ftpext';
    check(is_wp_error(luxureat_runtime_check_staging(true, $extra)), 'Unsupported filesystem must stop before copying');
    $wp_filesystem->method = 'direct';
    $failure = new WP_Error('copy_failed');
    check(luxureat_runtime_switch_theme($failure, $extra) === $failure, 'Copy failures preserved');
    mkdir($stage); file_put_contents($stage . '/style.css', 'incomplete');
    check(is_wp_error(luxureat_runtime_switch_theme(array('destination' => $stage), $extra)), 'Incomplete stage rejected');
    check((require get_template_directory() . '/routes.php') === 'old', 'Failed staging keeps live theme');
    $wp_filesystem->delete($stage, true); theme_files($stage, 'new');
    check(is_wp_error(luxureat_runtime_switch_theme(array('destination' => $stage . '-other'), $extra)), 'Wrong result destination rejected');

    $child = reader($root, 350000); wait_file($root . '/reader-ready');
    $start = microtime(true);
    $result = luxureat_runtime_switch_theme(array('destination' => $stage), $extra);
    check(proc_close($child) === 0, 'Existing reader completed');
    check(microtime(true) - $start >= .2, 'Switch must wait for existing theme reader');
    check(file_get_contents($root . '/reader-result') === 'old', 'Existing reader kept complete old theme');
    check(!is_wp_error($result) && (require get_template_directory() . '/routes.php') === 'new', 'New theme became live');
    check($result['destination'] === trailingslashit(get_template_directory()), 'Upgrader result points at live theme');
    check(!is_dir($stage . '-previous') && !is_dir($stage), 'Successful deployment cleaned code staging and backup');

    flock($GLOBALS['luxureat_runtime_lock'], LOCK_EX);
    $child = reader($root, 0); wait_file($root . '/reader-started'); usleep(100000); clearstatcache(true);
    check(!file_exists($root . '/reader-ready'), 'New reader must wait before loading theme PHP');
    flock($GLOBALS['luxureat_runtime_lock'], LOCK_SH);
    check(proc_close($child) === 0 && file_get_contents($root . '/reader-result') === 'new', 'Waiting reader got complete new theme');
    check(file_get_contents(WP_CONTENT_DIR . '/untouched-data') === 'keep', 'Non-theme data unchanged');

    $ddl = 'ALTER TABLE test_baiduseo_liuliang ADD INDEX baiduseo_visit_pid (pid, id), ALGORITHM=INPLACE, LOCK=NONE';
    check(luxureat_runtime_legacy_traffic_ddl($ddl) === 'ALTER TABLE test_baiduseo_liuliang ADD INDEX baiduseo_visit_pid (pid, id)', 'Legacy server keeps indexes without unsupported flags');
    $other = str_replace('test_baiduseo_liuliang', 'test_other_table', $ddl);
    check(luxureat_runtime_legacy_traffic_ddl($other) === $other, 'Other tables remain untouched');
    $select = 'SELECT * FROM test_baiduseo_liuliang';
    check(luxureat_runtime_legacy_traffic_ddl($select) === $select, 'Traffic reads remain untouched');
    foreach (array('5.6.6', '8.0.40', '10.11.6') as $version) {
        $wpdb->version = $version;
        check(luxureat_runtime_legacy_traffic_ddl($ddl) === $ddl, 'Modern server retains online DDL: ' . $version);
    }
    echo "PASS staged deployment, copy failure isolation, package boundaries, concurrent old/new readers, legacy DDL compatibility and data preservation; no network or mail.\n";
} finally {
    if (isset($GLOBALS['luxureat_runtime_lock']) && is_resource($GLOBALS['luxureat_runtime_lock'])) fclose($GLOBALS['luxureat_runtime_lock']);
    $wp_filesystem->delete($root, true);
}
