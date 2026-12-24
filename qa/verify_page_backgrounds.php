<?php
define('ABSPATH', __DIR__);
$hooks = array(); $mapping = array();
function add_action($name, $callback) { $GLOBALS['hooks'][] = $name; }
function luxureat_migration_pages() { return array('en/china-market-insights'=>(object) array('ID'=>1), 'zh/cooperation'=>(object) array('ID'=>2), 'en/cooperation'=>(object) array('ID'=>3), 'zh/certification'=>(object) array('ID'=>4), 'en/certification'=>(object) array('ID'=>5), 'zh/import-export-services'=>(object) array('ID'=>6), 'en/import-export-services'=>(object) array('ID'=>7)); }
function get_post_meta($id, $key, $single = false) { return $key === '_luxureat_migration_route' ? 'en/china-market-insights' : $GLOBALS['mapping']; }
class WP_Error {}
function is_wp_error($value) { return $value instanceof WP_Error; }
function luxureat_product_attachment_url($id, $type) { return ctype_digit((string) $id) && (int) $id === 42 ? 'https://example.test/wp-content/uploads/current.webp' : new WP_Error; }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }
function wp_get_attachment_image_url($id, $size) { return 'https://example.test/wp-content/uploads/mobile.webp'; }
function esc_url($value) { return htmlspecialchars($value, ENT_QUOTES); }
function luxureat_origin_upload_images($value) { return $value; }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../theme/page-background.php';
$post = (object) array('ID'=>1);
$mapping = array('china-market-hero'=>42, 'china-market-hero-mobile'=>42, 'unrelated'=>42);
$output = luxureat_page_background_css($post, 'en/china-market-insights');
list($hints, $css) = explode('<style', $output, 2);
check(substr_count($hints, 'as="image"') === 2 && str_contains($hints, 'media="(max-width:640px)" href="https://example.test/wp-content/uploads/mobile.webp"') && str_contains($hints, 'media="not all and (max-width:640px)" href="https://example.test/wp-content/uploads/current.webp"'), 'Preload exactly the CSS-selected market hero for the viewport');
check(substr_count($css, '/uploads/current.webp') === 2 && !str_contains($css, 'unrelated') && !str_contains($css, '/assets/'), 'Only current page native attachment selections');
check(str_contains($css, '@media(max-width:640px)') && substr_count($css, '/uploads/mobile.webp') === 2, 'Phone backgrounds use native smaller derivatives of each independently selected role');
$next = luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>''))));
check($next['china-market-hero'] === 0 && $next['china-market-hero-mobile'] === 42 && $next['unrelated'] === 42, 'Clearing desktop preserves independent mobile and other metadata');
$mapping = $next;
check(substr_count(luxureat_page_background_css($post, 'en/china-market-insights'), 'as="image"') === 1, 'Cleared desktop hero must not preload');
check(!str_contains(luxureat_page_background_css($post, 'en/china-market-insights'), '--lux-bg-china-market-hero:') && str_contains(luxureat_page_background_css($post, 'en/china-market-insights'), '--lux-bg-china-market-hero-mobile:'), 'Intentional empty background has no historical fallback');
check(is_wp_error(luxureat_page_background_editor_data($post, array('unknown'=>array(array('src'=>'42'))))), 'Unknown role rejected');
check(is_wp_error(luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>'999'))))), 'Invalid media rejected');
check(is_wp_error(luxureat_page_background_editor_data($post, array('china-market-hero'=>array(array('src'=>array()))))), 'Malformed media rejected');
$mapping = '';
foreach (array('zh/cooperation', 'en/cooperation') as $route) {
    check(luxureat_page_background_roles($route) === array('quote-desktop', 'quote-mobile', 'bulk-supply', 'hospitality', 'catalogue-texture'), 'Cooperation pickers available before assignment');
    check(luxureat_page_background_css($post, $route) === '', 'No quote background before assignment');
}
$mapping = array('quote-desktop'=>42, 'quote-mobile'=>0);
$css = luxureat_page_background_css($post, 'zh/cooperation');
check(str_contains($css, '--lux-bg-quote-desktop:') && !str_contains($css, '--lux-bg-quote-mobile:'), 'Respect cleared mobile quote selection');
check(luxureat_page_background_css($post, 'en/china-market-insights') === '', 'Quote roles stay on cooperation pages');
$mapping = array_fill_keys(array('bulk-supply', 'hospitality', 'catalogue-texture', 'food-safety', 'market-access'), 42);
foreach (array('zh/', 'en/') as $lang) {
    $cert = luxureat_page_background_css($post, $lang . 'certification');
    $coop = luxureat_page_background_css($post, $lang . 'cooperation');
    foreach ($mapping as $role=>$id) {
        $is_cert = in_array($role, array('food-safety','market-access'), true);
        $key = '--lux-bg-' . $role . ':';
        check(substr_count($is_cert ? $cert : $coop, $key) === 2, 'Desktop and mobile variants for ' . $role);
        check(!str_contains($is_cert ? $coop : $cert, $key), 'Background must stay on the selected page');
    }
}
$mapping = array_fill_keys(array('china-services-hero','china-services-hero-mobile','service-nav-import','service-nav-sourcing','service-nav-market-entry','contact-global-network'), 42);
foreach (array('zh','en') as $lang) {
    $route = $lang . '/import-export-services';
    $GLOBALS['luxureat_font_view'] = '<div class="lux-service-bento"></div>';
    list($hints, $styles) = explode('<style', luxureat_page_background_css($post, $route));
    check(substr_count($hints, 'fetchpriority="high"') === 2 && substr_count($hints, 'fetchpriority="low"') === 3, 'Only the viewport hero and first service row are hinted');
    check(str_contains($hints, 'fetchpriority="low" media="(max-width:640px)" href="https://example.test/wp-content/uploads/mobile.webp"') && str_contains($hints, 'media="(min-width:901px)" href="https://example.test/wp-content/uploads/current.webp"'), 'First row uses current responsive sources');
    check(substr_count($styles, '--lux-bg-contact-global-network:url("https://example.test/wp-content/uploads/mobile.webp")') === 2, 'Small service controls use the smaller attachment on both layouts');
    unset($GLOBALS['luxureat_font_view']);
    check(!str_contains(luxureat_page_background_css($post, $route), 'fetchpriority="low"'), 'No card hints after removing the service overview');
    $template = file_get_contents(dirname(__DIR__) . '/theme/pages/' . $route . '.php');
    check(str_contains($template, 'luxureat_page_background_head()') && strpos($template, 'luxureat_page_background_head()') < strpos($template, '<!-- lux:fonts:start -->'), 'Service hero hints precede fonts');
}
foreach (array('zh', 'en') as $lang) {
    $template = file_get_contents(dirname(__DIR__) . '/theme/pages/' . $lang . '/china-market-insights.php');
    $hint = strpos($template, 'luxureat_page_background_head()');
    check($hint !== false && $hint < strpos($template, '<!-- lux:fonts:start -->'), 'Market hero hints precede fonts');
}
$sourceCss = file_get_contents(dirname(__DIR__) . '/theme/assets/css/market-services.css');
$builtCss = file_get_contents(dirname(__DIR__) . '/.deploy/luxureat-static/assets/css/market-services.css');
check($sourceCss === $builtCss, 'The builder preserves all native visual CSS bytes');
check(!preg_match('~url\(["\']?\.\./media/(?:market-services|brand)/~', $builtCss), 'No bundled photo URL fallback');
echo "PASS native CSS role selection, independent mobile/desktop images, intentional empty values, editor validation and unchanged visual CSS.\n";
