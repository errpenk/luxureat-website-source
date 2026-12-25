<?php
define('ABSPATH', __DIR__);
function luxureat_early_page_assets($route) {}
function luxureat_current_route() { return 'zh/product'; }
function wp_print_inline_script_tag($script) { echo '<script>' . $script . '</script>'; }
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
        $expected = array($origin, $native . ',url("' . $url . '") format("woff2")');
    }
    if (luxureat_chinese_font_source($dir, $base, $file) !== $expected) {
        throw new RuntimeException('WordPress first and exact released backup required for ' . $file);
    }
}
if (!$matched) throw new RuntimeException('No installed fonts have a verified backup.');
list($url, $css) = luxureat_chinese_font_source($dir, $base, 'fonts.css');
if (!str_starts_with($url, $base) || str_contains($css, $cdn)) throw new RuntimeException('Unreleased hashes must stay local.');

$sheetVersion = substr(hash_file('sha256', $dir . 'fonts.css'), 0, 12);
foreach ($manifest['critical'] as $route=>$faces) {
    foreach (array(false, true) as $detail) {
        ob_start();
        luxureat_chinese_font_head($route, $detail, '<h1>Test</h1><p>Sample</p>');
        $html = ob_get_clean();
        if (!str_contains($html, $base . 'fonts.css?v=' . $sheetVersion)) throw new RuntimeException('Version the final deployed range sheet.');
        if (str_contains($html, 'src:url("' . $cdn) || substr_count($html, '@font-face{') !== substr_count($html, 'font-display:swap')) {
            throw new RuntimeException('Every font family must swap and use its native source first.');
        }
        preg_match_all('~as="font" type="font/woff2" crossorigin[^>]* href="([^"]+)"~', $html, $links);
        if (count($links[1]) !== ($detail ? 2 : 3)) throw new RuntimeException('Unexpected preload count.');
        foreach ($links[1] as $link) {
            if (!str_starts_with($link, $base) || !str_contains($html, 'src:url("' . $link . '") format("woff2")')) throw new RuntimeException('Preload must match the first WordPress source.');
        }
    }
}
echo "PASS WordPress-first font delivery, $matched verified backups and matching page and reader preloads.\n";

$source = dirname(__DIR__) . '/theme/assets/fonts/chinese/fonts.css';
$sheet = file_get_contents($dir . 'fonts.css');
$version = substr(hash_file('sha256', $source), 0, 12);
$active = $version === $released['rangeStylesheet'];
$count = 0;
foreach (glob($dir . '*-[0-9]*.woff2') as $path) {
    $file = basename($path);
    $local = $file . '?v=' . substr(hash_file('sha256', $path), 0, 10);
    $url = $cdn . 'lux-web-' . basename($path, '.woff2') . '-' . $version . '.woff2';
    $src = 'url("' . $local . '") format("woff2")' . ($active ? ',url("' . $url . '") format("woff2")' : '');
    if (!str_contains($sheet, 'src:' . $src . ';unicode-range:')) throw new RuntimeException('Unexpected font range source for ' . $file);
    $count++;
}
if (!$count || substr_count($sheet, $cdn) !== ($active ? $count : 0)) throw new RuntimeException('Unexpected range coverage.');
ob_start();
luxureat_chinese_font_head('blog', true, '<h1>龘</h1><p>霁</p>');
$html = ob_get_clean();
foreach (array('heading-118', 'body-096') as $stem) {
    $url = $cdn . 'lux-web-' . $stem . '-' . $version . '.woff2';
    $first = $base . $stem . '.woff2?v=' . substr(hash_file('sha256', $dir . $stem . '.woff2'), 0, 10);
    $src = 'url("' . $first . '") format("woff2")' . ($active ? ',url("' . $url . '") format("woff2")' : '');
    if (!str_contains($html, 'src:' . $src . ';unicode-range:') || str_contains($html, 'href="' . $cdn)) {
        throw new RuntimeException('Missing WordPress-first range or unexpected backup preload for ' . $stem);
    }
    if (str_starts_with($stem, 'heading-') && !str_contains($html, 'crossorigin href="' . $first)) throw new RuntimeException('Mismatched first-view range hint.');
}
echo "PASS $count ranged faces, CSS source order and first-view range hints.\n";
