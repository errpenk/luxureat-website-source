<?php
define('ABSPATH', __DIR__);
function get_template_directory() { return __DIR__ . '/../theme'; }
function luxureat_page_image_hint() {}
$functions = file_get_contents(__DIR__ . '/../theme/functions.php');
preg_match('/function luxureat_early_page_assets.*?\n\}/s', $functions, $early_assets);
eval($early_assets[0]);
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
    if (substr_count($html, 'data:font/woff2;base64,') !== (in_array($route, ['index','blog','product'], true) ? 0 : 3) || !str_contains($html, 'font-display:swap') || !str_contains($html, '/chinese/fonts.css?v=') || str_contains($html, 'font-display:block') || !str_contains($html, 'media="print"')) throw new RuntimeException('Check first viewport font delivery and nonblocking fallbacks.');
    $before = explode('data-lux-critical-fonts', $html, 2)[0];
    if (in_array($route, ['index','blog','product'], true)) {
        foreach (array_merge(array_values($files), array('latin.woff2')) as $font) {
            $version = $font . '?v=' . filemtime(get_template_directory() . '/assets/fonts/chinese/' . $font);
            if (!str_contains($before, 'crossorigin href="https://example.test/theme/assets/fonts/chinese/' . $version) ||
                substr_count($html, $version) !== 2) throw new RuntimeException('Each critical preload must match a versioned font source.');
        }
    }
    $sheet = $route === 'index' ? 'home' : 'site';
    if (!str_contains($before, 'integration.css?ver=' . filemtime(get_template_directory() . '/integration.css')) || !str_contains($before, "tailwind-$sheet.css?v=")) throw new RuntimeException('Main CSS must be discoverable before the inline font payload.');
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
if (!str_contains($first, 'heading-118.woff2?v=') || !str_contains($first, 'body-096.woff2?v=') || substr_count($first, 'rel="preload" as="font"') !== 1 || str_contains($first, 'heading-110.woff2?v=')) throw new RuntimeException('Load only missing ranges from the current first-view WordPress text.');
$edited = font_head_fixture('<h1>靐</h1><p></p>');
if (!str_contains($edited, 'heading-110.woff2?v=') || str_contains($edited, 'heading-118.woff2?v=') || str_contains($edited, 'body-096.woff2?v=')) throw new RuntimeException('A WordPress edit must update early font requests without rebuilding fonts.');
$covered = font_head_fixture('<h1>我们的愿景</h1><p></p>');
if (str_contains($covered, 'rel="preload" as="font"') || !str_contains($covered, 'lux-font-pending h1{visibility:hidden}') || str_contains($covered, 'font-display:block')) throw new RuntimeException('Covered first headings need no external font request or long text block.');
$empty = font_head_fixture('');
if (str_contains($empty, 'rel="preload" as="font"') || str_contains($empty, 'heading-118.woff2?v=')) throw new RuntimeException('Cleared or unavailable page content must not fall back to the old post title.');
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
    if (!str_contains($template, "'/assets/css/home-editorial.css?v=' . luxureat_asset_version(")) throw new RuntimeException('Homepage editorial CSS must change its cache key when the file changes.');
}
echo "PASS bilingual homepage CSS cache invalidation.\n";

if (str_contains(file_get_contents(__DIR__ . '/../theme/integration.css'), 'content-visibility:')) throw new RuntimeException('Intrinsic placeholder sizing must not stretch mobile card widths or defer visible content.');

if (preg_match('/KingHwa Search|ZhiSong Search/', file_get_contents(__DIR__ . '/../theme/integration.css'))) throw new RuntimeException('Search must inherit the existing Chinese font families, not undefined aliases.');

if (str_contains(file_get_contents(__DIR__ . '/../theme/assets/css/home-critical.css'), 'content-visibility:')) throw new RuntimeException('Critical CSS must not restore placeholder heights removed from the homepage.');

if ($manifest['sizes']['latin.woff2'] > 22000) throw new RuntimeException('Unexpected growth of the embedded Latin subset.');
if (!isset($manifest['critical']['product-caviar'])) throw new RuntimeException('Caviar detail must not fall through to the homepage.');
$GLOBALS['luxureat_font_view'] = '<h1>鲟</h1>';
ob_start(); luxureat_chinese_font_head('product-caviar'); $covered = ob_get_clean();
if (str_contains($covered, 'as="font"')) throw new RuntimeException('The detail heading subset should cover the sample glyph without additional files.');
echo "PASS compact Latin and product heading coverage.\n";

if (function_exists('mb_ord')) {
    $fixture = sys_get_temp_dir() . '/lux-font-' . bin2hex(random_bytes(6)) . '/';
    mkdir($fixture . 'headings', 0700, true);
    $name = 'headings/' . hash('sha256', '乙甲') . '.woff2';
    touch($fixture . $name);
    try {
        $match = luxureat_heading_subset('A甲甲乙', $fixture);
        if ($match !== array($name, 'U+4E59,U+7532')) throw new RuntimeException('Match only the sorted, distinct missing glyphs.');
        if (luxureat_heading_subset('甲乙丙', $fixture) !== '') throw new RuntimeException('An edited heading needs the original ranges.');
    } finally {
        unlink($fixture . $name);
        rmdir($fixture . 'headings');
        rmdir($fixture);
    }
}
foreach (array('heading','body') as $role) {
    foreach (array(900,901,902) as $block) {
        $file = "$role-$block.woff2";
        $path = get_template_directory() . '/assets/fonts/chinese/' . $file;
        if (!is_file($path) || !str_contains($css, $file . '?v=' . substr(hash_file('sha256', $path), 0, 10))) throw new RuntimeException('Missing versioned punctuation subset.');
    }
}
echo "PASS exact heading selection and versioned punctuation subsets.\n";
ob_start(); luxureat_chinese_font_head('blog', true); $article = ob_get_clean();
if (substr_count($article, 'data:font/woff2;base64,') !== 2 ||
    !str_contains($article, $manifest['critical']['blog']['body'].'?v=')) throw new RuntimeException('Cache the body subset across detail pages and retain the critical heading.');

foreach ($manifest['versions'] as $name=>$version) {
    $file = get_template_directory() . '/assets/fonts/chinese/' . $name;
    if (filesize($file) !== $manifest['sizes'][$name] || substr(hash_file('sha256', $file), 0, 10) !== $version || empty($manifest['coverage'][$name])) throw new RuntimeException("Invalid font pack: $name");
}
$GLOBALS['luxureat_font_view'] = '';
foreach (array_keys($manifest['critical']) as $route) {
    $detail = $route === 'product-caviar';
    ob_start(); luxureat_chinese_font_head($route, $detail); $view = ob_get_clean();
    $group = $detail ? 'reader' : $route . '-more';
    $bytes = 0;
    foreach (array('shared-heading', 'shared-body', 'menu-heading', "$group-heading", "$group-body") as $pack) {
        $name = $pack . '.woff2';
        if (!str_contains($view, $name . '?v=' . $manifest['versions'][$name])) throw new RuntimeException("Missing pack $name on $route");
        $bytes += $manifest['sizes'][$name];
    }
    if (!$detail && $route !== 'index') {
        $page_codes = explode(',', $manifest['coverage'][$group . '-heading.woff2']);
        preg_match('/menu-heading\.woff2[^}]*unicode-range:([^}]+)/', $view, $menu);
        if (array_intersect($page_codes, explode(',', $menu[1]))) throw new RuntimeException("Duplicate menu glyphs on $route");
        if ($bytes - $manifest['sizes']['menu-heading.woff2'] > 230000) throw new RuntimeException("Closed-menu phone font budget exceeded for $route");
    }
    if ($bytes > ($detail ? 700000 : 330000) || substr_count($view, 'as="font"') !== (in_array($route, ['index','blog','product'], true) ? 3 : 0)) throw new RuntimeException("Font packs must be bounded and fetched only for matching glyphs on $route");
}
if (!str_contains($article, 'reader-body.woff2?v=') || str_contains($article, 'blog-more-body.woff2')) throw new RuntimeException('Detail pages must reuse reader packs.');
echo "PASS versioned, bounded, on-demand shared, page and reader packs.\n";

foreach (array('heading'=>'KingHwa Guide', 'body'=>'ZhiSong Guide') as $role=>$family) {
    $first = "guide-start-$role.woff2";
    $next = "guide-order-$role.woff2";
    if (array_intersect(explode(',', $manifest['coverage'][$first]), explode(',', $manifest['coverage'][$next]))) {
        throw new RuntimeException("Overlapping purchase guide $role ranges");
    }
    foreach (array($first=>12000, $next=>42000) as $name=>$budget) {
        $url = $name . '?v=' . $manifest['versions'][$name];
        if ($manifest['sizes'][$name] > $budget || substr_count($article, $url) !== 1 ||
            !str_contains($article, $url . '") format("woff2");unicode-range:' . $manifest['coverage'][$name]) ||
            substr_count($article, 'font-family:"' . $family . '"') !== 2) throw new RuntimeException("Check on-demand guide pack $name");
    }
}
echo "PASS disjoint, on-demand purchase guide fonts with separate first-step budgets.\n";
