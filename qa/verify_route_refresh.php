<?php
// Exercise the deployed functions with synthetic routes and isolated WP hooks.
$source = file_get_contents(__DIR__ . '/../.deploy/luxureat-static/functions.php');
foreach (array('rewrite_rules', 'register_routes', 'refresh_changed_routes') as $name) {
    if (!preg_match('/function luxureat_static_' . $name . '\(\) \{.*?\n\}/s', $source, $match)) {
        throw new RuntimeException('Missing route function ' . $name);
    }
    eval($match[0]);
}
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
function luxureat_static_routes() { return $GLOBALS['routes']; }
function luxureat_static_aliases() { return $GLOBALS['aliases']; }
function add_rewrite_rule($pattern, $query, $position) {
    check($position === 'top', 'Preserve route priority');
    $GLOBALS['registered'][$pattern] = $query;
}
function wp_json_encode($value) { return json_encode($value); }
function get_option($name) { return $name === 'luxureat_static_route_version' ? $GLOBALS['version'] : true; }
function update_option($name, $value, $autoload) {
    check($name === 'luxureat_static_route_version' && !$autoload, 'Only store route state');
    $GLOBALS['version'] = $value;
}
function flush_rewrite_rules($hard) { check(!$hard, 'Only soft refreshes'); $GLOBALS['flushes']++; }
function wp_cache_clear_cache() { $GLOBALS['purges']++; }
function get_template_directory() { return __DIR__; }
function do_action($hook) { check($hook === 'litespeed_purge_all', 'Preserve existing purge'); }
function luxureat_queue_root_metadata() { $GLOBALS['publishes']++; }

$routes = array('zh'=>'home.php', 'en/blog/sample'=>'article.php');
$aliases = array('index.html'=>'zh');
$version = 'legacy';
$flushes = $purges = $publishes = 0;
luxureat_static_register_routes();
check($registered === array(
    '^zh/?$'=>'index.php?luxureat_path=zh',
    '^en\/blog\/sample/?$'=>'index.php?luxureat_path=en/blog/sample',
    '^index\.html/?$'=>'index.php?luxureat_path=index.html',
    '^$'=>'index.php?luxureat_path=__home',
), 'Preserve order, escaping, aliases and homepage');
luxureat_static_refresh_changed_routes();
luxureat_static_refresh_changed_routes();
check($flushes === 1 && $purges === 1 && $publishes === 1, 'Upgrade once, then skip unchanged requests');
$version['build'] = 'previous-build';
luxureat_static_refresh_changed_routes();
check($flushes === 1 && $purges === 2 && $publishes === 2, 'Code-only releases still purge pages and publish metadata');
$routes['zh'] = 'changed.php';
$aliases['index.html'] = 'en/blog/sample';
luxureat_static_refresh_changed_routes();
check($flushes === 1 && $purges === 3 && $publishes === 3, 'Changed template and alias targets refresh output only');
$routes['zh/new'] = 'new.php';
luxureat_static_refresh_changed_routes();
unset($routes['en/blog/sample']);
luxureat_static_refresh_changed_routes();
unset($aliases['index.html']);
luxureat_static_refresh_changed_routes();
check($flushes === 4 && $purges === 6 && $publishes === 6, 'Added and removed routes and aliases refresh rules');
echo "PASS route registration, deployment refresh and cache invalidation.\n";
