<?php
define('ABSPATH', __DIR__);
function esc_url($v) { return htmlspecialchars($v, ENT_QUOTES); }
function get_template_directory_uri() { return 'https://example.test/theme'; }
require __DIR__ . '/../theme/chinese-fonts.php';
$manifest = json_decode(file_get_contents(__DIR__ . '/../theme/assets/fonts/chinese/manifest.json'), true);
foreach ($manifest['critical'] as $route=>$files) {
    ob_start(); luxureat_chinese_font_head($route); $html = ob_get_clean();
    if (substr_count($html, 'data:font/woff2;base64,') !== 3 || !str_contains($html, 'font-display:swap') || !str_contains($html, '/chinese/fonts.css?v=') || str_contains($html, 'font-display:block') || !str_contains($html, 'media="print"')) throw new RuntimeException('First viewport must not wait for a separate CJK font request.');
    if (array_sum(array_map(fn($name)=>$manifest['sizes'][$name], $files)) + $manifest['sizes']['latin.woff2'] > 105000) throw new RuntimeException('First-view inline fonts exceed 105 KB.');
}
$css = file_get_contents(__DIR__ . '/../theme/assets/fonts/chinese/fonts.css');
if (!str_contains($css, 'unicode-range:') || preg_match('/OldSong-site|ZhiSong-site|font-display:block/', $css)) throw new RuntimeException('CJK delivery must be ranged, not a blocking whole-site download.');
foreach (array('france', 'italy') as $country) if (!is_file(__DIR__ . '/../theme/assets/media/flags/' . $country . '.svg')) throw new RuntimeException('Gallery flag missing.');
echo "PASS first-view inline fonts, bounded size, ranged font delivery and required gallery flags.\n";

foreach (array('zh', 'en') as $lang) {
    $template = file_get_contents(__DIR__ . '/../theme/pages/' . $lang . '/index.php');
    if (str_contains($template, 'content-visibility:')) throw new RuntimeException('Homepage content must paint without waiting for viewport containment.');
    if (!str_contains($template, "'/assets/css/home-editorial.css?v=' . filemtime(")) throw new RuntimeException('Homepage editorial CSS must change its cache key when the file changes.');
}
echo "PASS bilingual homepage CSS cache invalidation.\n";

if (str_contains(file_get_contents(__DIR__ . '/../theme/integration.css'), 'content-visibility:')) throw new RuntimeException('Intrinsic placeholder sizing must not stretch mobile card widths or defer visible content.');

if (preg_match('/KingHwa Search|ZhiSong Search/', file_get_contents(__DIR__ . '/../theme/integration.css'))) throw new RuntimeException('Search must inherit the existing Chinese font families, not undefined aliases.');

if (str_contains(file_get_contents(__DIR__ . '/../theme/assets/css/home-critical.css'), 'content-visibility:')) throw new RuntimeException('Critical CSS must not restore placeholder heights removed from the homepage.');
