<?php
define('ABSPATH', __DIR__);
function esc_url($v) { return htmlspecialchars($v, ENT_QUOTES); }
function get_template_directory_uri() { return 'https://example.test/theme'; }
function wp_strip_all_tags($v) { return strip_tags($v); }
function wp_json_encode($v, $flags = 0) { return json_encode($v, $flags); }
function luxureat_current_route() { return 'zh/blog/fixture'; }
function luxureat_static_seo_catalog() { return array('zh/blog/fixture'=>array('lang'=>'zh', 'native_id'=>1)); }
function luxureat_content_route_available($route) { return $GLOBALS['available'] ?? true; }
function get_post($id) { return (object) array('post_title'=>'龘', 'post_excerpt'=>'霁'); }
$GLOBALS['luxureat_font_view'] = '';
require __DIR__ . '/../theme/chinese-fonts.php';
$manifest = json_decode(file_get_contents(__DIR__ . '/../theme/assets/fonts/chinese/manifest.json'), true);
foreach ($manifest['critical'] as $route=>$files) {
    ob_start(); luxureat_chinese_font_head($route); $html = ob_get_clean();
    if (substr_count($html, 'data:font/woff2;base64,') !== 3 || !str_contains($html, 'font-display:swap') || !str_contains($html, '/chinese/fonts.css?v=') || str_contains($html, 'font-display:block') || !str_contains($html, 'media="print"')) throw new RuntimeException('First viewport must not wait for a separate CJK font request.');
    foreach ($files as $file) if (empty($manifest['coverage'][$file])) throw new RuntimeException('Each critical font needs its actual glyph coverage.');
    if (array_sum(array_map(fn($name)=>$manifest['sizes'][$name], $files)) + $manifest['sizes']['latin.woff2'] > 105000) throw new RuntimeException('First-view inline fonts exceed 105 KB.');
}
$css = file_get_contents(__DIR__ . '/../theme/assets/fonts/chinese/fonts.css');
if (!str_contains($css, 'unicode-range:') || preg_match('/OldSong-site|ZhiSong-site|font-display:block/', $css)) throw new RuntimeException('CJK delivery must be ranged, not a blocking whole-site download.');
foreach (array('france', 'italy') as $country) if (!is_file(__DIR__ . '/../theme/assets/media/flags/' . $country . '.svg')) throw new RuntimeException('Gallery flag missing.');
function font_head_fixture($html) {
    $GLOBALS['luxureat_font_view'] = $html;
    ob_start(); luxureat_chinese_font_head('our-vision'); return ob_get_clean();
}
$first = font_head_fixture('<h1>龘</h1><p>霁</p>');
if (!str_contains($first, 'heading-118.woff2?v=') || !str_contains($first, 'body-096.woff2?v=') || substr_count($first, 'rel="preload"') !== 1 || str_contains($first, 'heading-110.woff2?v=')) throw new RuntimeException('Load only missing ranges from the current first-view WordPress text.');
$edited = font_head_fixture('<h1>靐</h1><p></p>');
if (!str_contains($edited, 'heading-110.woff2?v=') || str_contains($edited, 'heading-118.woff2?v=') || str_contains($edited, 'body-096.woff2?v=')) throw new RuntimeException('A WordPress edit must update early font requests without rebuilding fonts.');
$covered = font_head_fixture('<h1>我们的愿景</h1><p></p>');
if (str_contains($covered, 'rel="preload"') || !str_contains($covered, 'lux-font-pending h1{visibility:hidden}') || str_contains($covered, 'font-display:block')) throw new RuntimeException('Covered first headings need no external font request or long text block.');
$empty = font_head_fixture('');
if (str_contains($empty, 'rel="preload"') || str_contains($empty, 'heading-118.woff2?v=')) throw new RuntimeException('Cleared or unavailable page content must not fall back to the old post title.');
$escaped = font_head_fixture('<h1>&lt;/script&gt;&lt;script&gt;bad&lt;/script&gt;</h1>');
if (substr_count($escaped, '</script>') !== 1 || str_contains($escaped, '<script>bad')) throw new RuntimeException('Current text must be safely serialized into the font request script.');
unset($GLOBALS['luxureat_font_view']);
ob_start(); luxureat_chinese_font_head('blog'); $article = ob_get_clean();
if (!str_contains($article, 'heading-118.woff2?v=')) throw new RuntimeException('Direct article routes must select the current public title font range.');
$GLOBALS['available'] = false;
ob_start(); luxureat_chinese_font_head('blog'); $private = ob_get_clean();
if (str_contains($private, 'heading-118.woff2?v=') || str_contains($private, 'body-096.woff2?v=')) throw new RuntimeException('Nonpublic article text must not enter the font head.');
if (!str_contains(file_get_contents(__DIR__ . '/../theme/pages/zh/our-vision.php'), "luxureat_chinese_font_head('our-vision')")) throw new RuntimeException('Vision must use its own first-view font subset.');
echo "PASS bounded first-view fonts, actual coverage, edited/cleared/public/private WordPress text, safe serialization and ranged delivery.\n";

foreach (array('zh', 'en') as $lang) {
    $template = file_get_contents(__DIR__ . '/../theme/pages/' . $lang . '/index.php');
    if (str_contains($template, 'content-visibility:')) throw new RuntimeException('Homepage content must paint without waiting for viewport containment.');
    if (!str_contains($template, "'/assets/css/home-editorial.css?v=' . filemtime(")) throw new RuntimeException('Homepage editorial CSS must change its cache key when the file changes.');
}
echo "PASS bilingual homepage CSS cache invalidation.\n";

if (str_contains(file_get_contents(__DIR__ . '/../theme/integration.css'), 'content-visibility:')) throw new RuntimeException('Intrinsic placeholder sizing must not stretch mobile card widths or defer visible content.');

if (preg_match('/KingHwa Search|ZhiSong Search/', file_get_contents(__DIR__ . '/../theme/integration.css'))) throw new RuntimeException('Search must inherit the existing Chinese font families, not undefined aliases.');

if (str_contains(file_get_contents(__DIR__ . '/../theme/assets/css/home-critical.css'), 'content-visibility:')) throw new RuntimeException('Critical CSS must not restore placeholder heights removed from the homepage.');
