<?php
define('ABSPATH', sys_get_temp_dir() . '/luxureat-feed-test-' . bin2hex(random_bytes(6)) . '/');
$uuid = 0; $options = array(); $hooks = array(); $rows = array('en'=>array(), 'zh'=>array()); $shared = array();
function add_action($name, $callback, ...$args) { $GLOBALS['hooks'][$name][] = $callback; }
function register_rest_route($namespace, $path, $config) { $GLOBALS['route'] = $config; }
class WP_REST_Response {
    public $headers = array();
    function __construct(public $data, public $status = 200) {}
    function header($name, $value) { $this->headers[$name] = $value; }
}
function get_option($name, $default = false) { return $GLOBALS['options'][$name] ?? $default; }
function update_option($name, $value, ...$args) { $GLOBALS['options'][$name] = $value; }
function trailingslashit($value) { return rtrim($value, '/') . '/'; }
function wp_mkdir_p($path) { return is_dir($path) || mkdir($path, 0755, true); }
function wp_generate_uuid4() { return 'dirty-' . ++$GLOBALS['uuid']; }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function wp_strip_all_tags($value, $breaks) { return trim(strip_tags($value)); }
function rest_url($path) { return 'https://example.test/wp-json/' . $path; }
function luxureat_static_url($lang) { return 'https://example.test/' . $lang . '/'; }
function luxureat_shared_roles() { return array('privacy', 'footer-contact'); }
function luxureat_migration_pages() { return $GLOBALS['migration_pages'] ?? array(); }
function luxureat_shared_post($role, $lang) { return $GLOBALS['shared'][$lang][$role] ?? null; }
function luxureat_content_search($request) {
    if (!empty($GLOBALS['concurrent_edit'])) { $GLOBALS['concurrent_edit'] = false; update_option('luxureat_knowledge_feed_dirty', 'new-edit'); }
    return new class($GLOBALS['rows'][$request['lang']]) {
        function __construct(private $data) {}
        function get_data() { return $this->data; }
    };
}
function check($condition) { if (!$condition) throw new RuntimeException('Knowledge feed assertion failed.'); }
require __DIR__ . '/../theme/knowledge-feed.php';
$options['luxureat_migration_enabled'] = array('zh/new', 'en/new');
$GLOBALS['migration_pages'] = array(
    'zh/new'=>(object) array('post_title'=>'Current additions', 'post_status'=>'publish', 'post_password'=>'', 'post_content'=>'<p class="lux-page-hero-subtitle">目前供应甲，乙即将上新</p><header class="lux-new-editorial-intro"><p>Unrelated introduction</p></header><p>Unrelated long content</p>'),
    'en/new'=>(object) array('post_title'=>'Private additions', 'post_status'=>'private', 'post_password'=>'', 'post_content'=>'<p class="lux-page-hero-subtitle">Private canary</p>'),
);
$availability = luxureat_knowledge_availability();
check(str_contains($availability, '目前供应甲') && str_contains($availability, '乙即将上新') && !str_contains($availability, 'Private canary') && !str_contains($availability, 'Unrelated long content'));
$GLOBALS['migration_pages']['zh/new']->post_password = 'protected';
check(!str_contains(luxureat_knowledge_availability(), '目前供应甲'));
$GLOBALS['migration_pages']['zh/new']->post_password = '';
$options['luxureat_migration_enabled'] = array(); check(!str_contains(luxureat_knowledge_availability(), '目前供应甲'));
$options['luxureat_migration_enabled'] = array('zh/new');
$GLOBALS['migration_pages']['zh/new']->post_content = '<p class="lux-page-hero-subtitle">' . str_repeat('长', 901) . '</p>';
check(str_contains(luxureat_knowledge_availability(), 'summary unavailable'));
$GLOBALS['migration_pages'] = array();
$rows['zh'][] = array('title'=>'当前 & <标题>', 'href'=>'https://example.test/current/', 'text'=>'正文鱼子酱 <script>文本</script>');
$rows['en'][] = array('title'=>'Current English', 'href'=>'https://example.test/en/current/', 'text'=>'Current English body');
$shared['zh']['privacy'] = (object) array('post_title'=>'Current privacy', 'post_content'=>'<p>Current policy</p>');
check(luxureat_publish_knowledge_feed());
$directory = ABSPATH . '.well-known/luxureat-knowledge/';
$contents = '';
foreach (glob($directory . 'part-*.html') as $file) {
    $part = file_get_contents($file);
    check(strlen($part) <= 45034 && str_ends_with($part, '<!-- luxureat-knowledge-complete -->'));
    $contents .= $part;
}
check(count(glob($directory . 'part-*.html')) === 32 && str_contains($contents, '当前 &amp; &lt;标题&gt;') && str_contains($contents, '正文鱼子酱 &lt;script&gt;') && str_contains($contents, 'Current English body') && str_contains($contents, 'Current policy'));
$firstVersion = json_decode(file_get_contents($directory . 'manifest.json'), true)['version'];
check(luxureat_publish_knowledge_feed() && json_decode(file_get_contents($directory . 'manifest.json'), true)['version'] === $firstVersion);
$rows = array('en'=>array(), 'zh'=>array()); $shared = array();
check(luxureat_publish_knowledge_feed());
foreach (glob($directory . 'part-*.html') as $file) check(!str_contains(file_get_contents($file), 'Current English') && !str_contains(file_get_contents($file), 'Current policy'));
$rows['en'][] = array('title'=>'Hidden', 'href'=>'https://example.test/private/', 'text'=>'Do not expose');
$options['blog_public'] = '0'; check(luxureat_publish_knowledge_feed());
foreach (glob($directory . 'part-*.html') as $file) check(!str_contains(file_get_contents($file), 'Do not expose'));
$options['blog_public'] = '1'; $rows['en'][0]['text'] = str_repeat('x', 100001);
check(!luxureat_publish_knowledge_feed() && $options['luxureat_knowledge_feed_error'] === 'capacity');
foreach (glob($directory . 'part-*.html') as $file) check(str_contains(file_get_contents($file), 'Knowledge sync unavailable'));
check(json_decode(file_get_contents($directory . 'manifest.json'), true)['ready'] === false);
$GLOBALS['luxureat_cms_posts'] = array('stale'); $GLOBALS['luxureat_seo_catalog'] = array('stale');
luxureat_queue_knowledge_feed(); luxureat_queue_knowledge_feed();
check($GLOBALS['luxureat_cms_posts'] === array() && $GLOBALS['luxureat_seo_catalog'] === null && !isset($hooks['shutdown']) && get_option('luxureat_knowledge_feed_dirty') !== '');
foreach (array('clean_post_cache', 'before_delete_post', 'added_post_meta', 'updated_post_meta', 'deleted_post_meta', 'after_switch_theme', 'updated_option', 'init') as $hook) check(isset($hooks[$hook]));
function get_posts($args) { return $GLOBALS['native_posts']; }
function get_post_meta($id, $key, $single) { return array('_luxureat_source_id'=>'fixture', '_luxureat_lang'=>'en')[$key] ?? ''; }
$functions = file_get_contents(__DIR__ . '/../theme/functions.php');
foreach (array('luxureat_cms_posts', 'luxureat_cms_post') as $name) {
    preg_match('/function ' . $name . '\([^\n]*\) \{.*?\n\}/s', $functions, $match);
    eval($match[0]);
}
$GLOBALS['native_posts'] = array((object) array('ID'=>1, 'post_title'=>'Before edit'));
check(luxureat_cms_post('fixture', 'en', 'blog')->post_title === 'Before edit');
$GLOBALS['native_posts'] = array((object) array('ID'=>1, 'post_title'=>'After edit'));
luxureat_queue_knowledge_feed();
check(luxureat_cms_post('fixture', 'en', 'blog')->post_title === 'After edit');
$GLOBALS['native_posts'] = array(); luxureat_queue_knowledge_feed();
check(luxureat_cms_post('fixture', 'en', 'blog') === null);
$rows = array('en'=>array(), 'zh'=>array()); $options['luxureat_knowledge_feed_dirty'] = 'before-build'; $GLOBALS['concurrent_edit'] = true;
check(luxureat_publish_knowledge_feed() && get_option('luxureat_knowledge_feed_built') === 'before-build' && get_option('luxureat_knowledge_feed_dirty') === 'new-edit');
($hooks['rest_api_init'][0])();
check($GLOBALS['route']['permission_callback'] === '__return_true');
$response = ($GLOBALS['route']['callback'])();
check($response->status === 200 && $response->data['ready'] && $response->headers['Cache-Control'] === 'no-store' && get_option('luxureat_knowledge_feed_built') === 'new-edit');
$response = ($GLOBALS['route']['callback'])(); check($response->status === 200);
foreach (glob($directory . '*') as $file) unlink($file);
unlink($directory . '.htaccess'); unlink($directory . '.lock');
rmdir($directory); rmdir(dirname($directory)); rmdir(ABSPATH);
echo "PASS knowledge feed: complete bilingual text and shared content, HTML escaping, stable versions, removal, private site, bounded responses, fail-closed capacity and change hooks.\n";
