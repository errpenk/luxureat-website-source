<?php
define('ABSPATH', __DIR__);
$hooks = array(); $mapping = array();
function add_action($name, $callback) { $GLOBALS['hooks'][] = $name; }
function get_post_meta($id, $key, $single = false) { return $key === '_luxureat_migration_route' ? 'en/china-market-insights' : $GLOBALS['mapping']; }
class WP_Error {}
function is_wp_error($value) { return $value instanceof WP_Error; }
function luxureat_product_attachment_url($id, $type) { return ctype_digit((string) $id) && (int) $id === 42 ? 'https://example.test/wp-content/uploads/current.webp' : new WP_Error; }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../scripts/templates/page-background.php';
$m = luxureat_page_background_manifest(); $uses = 0;
foreach ($m['roles'] as $role=>$a) {
    check(preg_match('/^[a-z0-9-]+$/', $role), 'Safe exact CSS variable name');
    $file = dirname(__DIR__) . '/assets/' . $a['path'];
    check(is_file($file) && hash_file('sha256', $file) === $a['sha256'] && filesize($file) === $a['bytes'], 'Audited original bytes');
}
foreach ($m['records'] as $r) { foreach ($r['roles'] as $role) check(isset($m['roles'][$role]), 'Known background role'); $uses += count($r['roles']); }
check($uses === 82 && count($m['uiIcons']) === 5 && luxureat_page_background_roles('en') === array(), 'Four pages, separate language uses and explicit city icon exceptions');
$post = (object) array('ID'=>1);
$mapping = array('china-market-hero'=>42, 'china-market-hero-mobile'=>42, 'unrelated'=>42);
$css = luxureat_page_background_css($post, 'en/china-market-insights');
check(substr_count($css, '/uploads/current.webp') === 2 && !str_contains($css, 'unrelated') && !str_contains($css, '/assets/'), 'Only current page native attachment selections');
$next = luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>''))));
check($next['china-market-hero'] === 0 && $next['china-market-hero-mobile'] === 42 && $next['unrelated'] === 42, 'Clearing desktop preserves independent mobile and other metadata');
$mapping = $next;
check(!str_contains(luxureat_page_background_css($post, 'en/china-market-insights'), '--lux-bg-china-market-hero:') && str_contains(luxureat_page_background_css($post, 'en/china-market-insights'), '--lux-bg-china-market-hero-mobile:'), 'Intentional empty background has no historical fallback');
check(is_wp_error(luxureat_page_background_editor_data($post, array('unknown'=>array(array('src'=>'42'))))), 'Unknown role rejected');
check(is_wp_error(luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>'999'))))), 'Invalid media rejected');
check(is_wp_error(luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>array()))))), 'Malformed media rejected');
check(in_array('admin_post_luxureat_background_originals', $hooks, true) && in_array('admin_post_luxureat_page_backgrounds', $hooks, true), 'Explicit preparation actions');
$sourceCss = file_get_contents(dirname(__DIR__) . '/assets/css/market-services.css');
$builtCss = file_get_contents(dirname(__DIR__) . '/.deploy/luxureat-static/assets/css/market-services.css');
foreach ($m['roles'] as $role=>$a) $sourceCss = str_replace('url("../' . $a['path'] . '")', 'var(--lux-bg-' . $role . ', none)', $sourceCss);
check($sourceCss === $builtCss, 'Only photo URL bindings change; all selectors, gradients, positions and responsive rules preserved');
check(!preg_match('~url\(["\']?\.\./media/(?:market-services|brand)/~', $builtCss), 'No bundled photo URL fallback');
echo "PASS 41 original hashes, 82 language-specific uses, native selection/clearing/validation, explicit actions and identical CSS except photo bindings.\n";
