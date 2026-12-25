<?php
// Exercise the actual built styles and the same WordPress tag filter order.
$dir = dirname(__DIR__) . '/.deploy/luxureat-static';
$php = file_get_contents($dir . '/functions.php');
foreach (array('early_page_assets', 'inline_style', 'static_filter_plugin_style') as $name) {
    if (!preg_match('/function luxureat_' . $name . '\(.*?\n\}/s', $php, $match)) throw new RuntimeException($name);
    eval(str_replace('__DIR__', var_export($dir, true), $match[0]));
}
function luxureat_page_image_hint() { echo 'hero'; }
function get_template_directory() { return $GLOBALS['dir']; }
function get_template_directory_uri() { return 'https://example.test/theme'; }
function esc_url($s) { return $s; }
function esc_attr($s) { return htmlspecialchars($s); }
function luxureat_static_current_path() { return 'en/product'; }
function luxureat_static_aliases() { return array(); }
function luxureat_static_routes() { return array(); }
function check($ok) { if (!$ok) throw new RuntimeException('Unexpected stylesheet delivery'); }

foreach (array('product'=>'', 'contact'=>'<section class="lux-home-hero">', 'certification'=>'') as $route=>$view) {
    $GLOBALS['luxureat_font_view'] = $view;
    ob_start(); luxureat_early_page_assets($route); $hints = ob_get_clean();
    check($hints === 'hero');
    $html = luxureat_static_filter_plugin_style('<link>', 'luxureat-integration');
    check(str_contains($html, '<style data-lux-sheet="integration">'));
    check(str_contains($html, '.lux-product-gallery') && str_contains($html, '.lux-welcome-card'));
    check(str_contains($html, '.lux-home-hero{') === ($route !== 'product'));
    check(str_contains($html, 'url("https://example.test/theme/assets/fonts/') && !str_contains($html, 'url("assets/'));
    check(luxureat_static_filter_plugin_style('<link>', 'other-plugin') === '<link>');
}
$GLOBALS['luxureat_product_listing'] = true;
foreach (array('products-main'=>'product-list.css', 'recipe-topic'=>'inner.css', 'home-hero'=>'integration.css') as $name=>$sheet) {
    $GLOBALS['luxureat_font_view'] = '<main class="lux-' . $name . '">';
    ob_start(); luxureat_early_page_assets('product'); ob_end_clean();
    check($GLOBALS['luxureat_inner_sheet'] === $sheet);
}
unset($GLOBALS['luxureat_product_listing']);
foreach (array('reader-share', 'our-vision', 'buttons', 'product-compare') as $name) {
    check(str_contains(luxureat_static_filter_plugin_style('<link>', 'luxureat-' . $name), 'data-lux-sheet="' . $name . '"'));
}
foreach (array('market-services', 'import-export-catalogues') as $name) {
    $css = luxureat_inline_style($name);
    check(!str_contains($css, 'url("../') && str_contains($css, 'url("https://example.test/theme/assets/'));
}
echo "PASS template asset URLs, hero-only hints, specialized blocks and control styles.\n";
