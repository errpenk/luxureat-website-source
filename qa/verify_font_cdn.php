<?php
define('ABSPATH', __DIR__);
function luxureat_early_page_assets($route) {}
function get_template_directory_uri() { return 'https://example.test/theme'; }
function esc_url($value) { return htmlspecialchars($value, ENT_QUOTES); }
function esc_attr($value) { return htmlspecialchars($value, ENT_QUOTES); }
function wp_strip_all_tags($value) { return strip_tags($value); }

$theme = dirname(__DIR__) . '/.deploy/luxureat-static';
require $theme . '/chinese-fonts.php';
$dir = $theme . '/assets/fonts/chinese/';
$base = get_template_directory_uri() . '/assets/fonts/chinese/';
$cdn = 'https://res.cloudinary.com/nxrm8igf/raw/upload/';
$manifest = json_decode(file_get_contents($dir . 'manifest.json'), true);
$released = json_decode(file_get_contents($dir . 'cdn-files.json'), true);
if (!$released) throw new RuntimeException('Missing released font versions.');

$matched = 0;
foreach (glob($dir . '*.woff2') as $path) {
    $file = basename($path);
    if (preg_match('/-\d+\.woff2$/', $file)) continue;
    $version = substr(hash_file('sha256', $path), 0, 12);
    $origin = $base . $file . '?v=' . $version;
    $native = 'url("' . $origin . '") format("woff2")';
    $expected = array($origin, $native);
    if (isset($released[$version])) {
        $matched++;
        $url = $cdn . 'lux-web-' . $released[$version] . '-' . $version . '.woff2';
        $expected = array($url, 'url("' . $url . '") format("woff2"),' . $native);
    }
    if (luxureat_chinese_font_source($dir, $base, $file) !== $expected) {
        throw new RuntimeException('Font delivery and native fallback must match the installed bytes for ' . $file);
    }
}
if (!$matched) throw new RuntimeException('No installed fonts use the CDN.');
list($url, $css) = luxureat_chinese_font_source($dir, $base, 'fonts.css');
if (!str_starts_with($url, $base) || str_contains($css, $cdn)) throw new RuntimeException('Unreleased hashes must stay local.');

foreach ($manifest['critical'] as $route=>$faces) {
    foreach (array(false, true) as $detail) {
        ob_start();
        luxureat_chinese_font_head($route, $detail, '<h1>Test</h1><p>Sample</p>');
        $html = ob_get_clean();
        preg_match_all('~as="font" type="font/woff2" crossorigin href="([^"]+)"~', $html, $links);
        if (count($links[1]) !== ($detail ? 2 : 3)) throw new RuntimeException('Unexpected preload count.');
        foreach ($links[1] as $link) {
            if (!str_contains($html, 'src:url("' . $link . '") format("woff2")')) throw new RuntimeException('Preload does not match the first font source.');
        }
    }
}
echo "PASS versioned font delivery, native fallback and matching page and reader preloads.\n";
