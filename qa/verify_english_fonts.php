<?php
define('ABSPATH', __DIR__);
function get_template_directory_uri() { return 'https://example.test/theme'; }
function esc_url($url) { return htmlspecialchars($url, ENT_QUOTES, 'UTF-8'); }
function luxureat_asset_version($path) { return substr(hash_file('sha256', $path), 0, 12); }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../theme/english-fonts.php';

$directory = __DIR__ . '/../theme/assets/fonts/';
$manifest = json_decode(file_get_contents($directory . 'english.json'), true);
$covered = array();
foreach (array('latin', 'extra') as $range) {
    foreach (explode(',', $manifest[$range]) as $interval) {
        check(preg_match('/^U\+([A-F0-9]+)(?:-([A-F0-9]+))?$/', $interval, $match), 'Valid unicode-range');
        $last = hexdec($match[2] ?? $match[1]);
        for ($c = hexdec($match[1]); $c <= $last; ++$c) {
            check(!isset($covered[$c]), 'Avoid overlapping font requests');
            $covered[$c] = $range;
        }
    }
}
foreach (array_merge(range(32, 126), array(0xE9, 0xF9, 0x152, 0x303, 0x2019, 0x2014, 0x20AC, 0x2192)) as $c) {
    check(($covered[$c] ?? '') === 'latin', 'Keep Western accents, punctuation and arrows in the subset');
}
check($covered[0x416] === 'extra' && !isset($covered[0x4E00]), 'Preserve Cyrillic without claiming Chinese glyphs');

ob_start();
luxureat_english_font_head();
$html = ob_get_clean();
check(substr_count($html, '<link') === 2 && substr_count($html, 'font-display:swap') === 14, 'Only regular subsets should preload');
$faces = array();
$total = 0;
foreach ($manifest['faces'] as list($family, $weight, $style, $subset, $full)) {
    $faces[] = "$family $weight $style";
    foreach (array('latin'=>$subset, 'extra'=>$full) as $range=>$file) {
        $path = $directory . $file;
        check(file_get_contents($path, false, null, 0, 4) === 'wOF2', 'Expected WOFF2 ' . $file);
        $url = get_template_directory_uri() . '/assets/fonts/' . $file . '?v=' . luxureat_asset_version($path);
        check(str_contains($html, 'font-family:"' . $family . '";font-weight:' . $weight . ';font-style:' . $style
            . ';font-display:swap;src:url("' . $url . '") format("woff2");unicode-range:' . $manifest[$range] . '}'), 'Check face and asset version for ' . $file);
        if ($range === 'latin' && $weight === 400 && $style === 'normal') {
            check(str_contains($html, 'as="font" type="font/woff2" crossorigin href="' . $url . '"'), 'Preload must reuse the CSS response');
            $total += filesize($path);
        }
    }
    check(filesize($directory . $subset) < filesize($directory . $full) * 0.65, 'Keep the subset compact');
}
sort($faces);
check($faces === array('Nyght Serif 400 italic', 'Nyght Serif 400 normal', 'Nyght Serif 700 normal', 'Spectral 300 normal', 'Spectral 400 italic', 'Spectral 400 normal', 'Spectral 600 normal'), 'Preserve English font weights and styles');
check($total < 46000, 'Bound initial font transfer');
echo "PASS English inner-page fonts, versioned preloads ($total bytes), fallback coverage and all seven styles.\n";
