<?php
define('ABSPATH', __DIR__);
class WP_Error {}
function is_wp_error($value) { return $value instanceof WP_Error; }
function luxureat_content_body($request) { return $GLOBALS['missing'] ?? false ? new WP_Error() : (object) array('data' => array('product' => $GLOBALS['product'])); }
function luxureat_cms_post(...$args) { return (object) array('ID' => 1); }
function luxureat_static_url($path) { return 'https://example.test/' . $path . '/'; }
function esc_html($value) { return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function esc_attr($value) { return esc_html((string) $value); }
function esc_url($value) { return esc_attr($value); }
function wp_json_encode($value) { return json_encode($value); }
function get_post_thumbnail_id($id) { return 7; }
function wp_get_attachment_image(...$args) { return '<img src="https://example.test/uploads/current-cover.webp" width="1000" height="1000" alt="Current title">'; }
function luxureat_origin_upload_images($value) { return $value; }
function luxureat_cms_responsive_images($value) { $GLOBALS['responsive_calls'] = ($GLOBALS['responsive_calls'] ?? 0) + 1; return $value; }
require __DIR__ . '/../theme/product-detail.php';
function check($ok) { if (!$ok) throw new RuntimeException('Product detail assertion failed.'); }
$GLOBALS['product'] = array('id' => 'current', 'category' => 'caviar', 'title' => 'Current title', 'desc' => 'Current summary', 'image' => 'https://example.test/uploads/current-cover.webp', 'gallery' => array('https://example.test/uploads/current-cover.webp', 'https://example.test/uploads/current-label.webp'), 'brochure' => 'https://example.test/uploads/current.pdf', 'bodySlots' => array('proseHtml' => '<h2>Current WP body 更新</h2><ul><li>Keep current text</li></ul>', 'facts' => array(array('labelHtml' => 'Nutrition', 'valueHtml' => '250 kcal; Salt &lt; 4 g', 'nutrition' => true))), 'storageImages' => array(array('src' => 'https://example.test/uploads/desktop.webp', 'mobileSrc' => 'https://example.test/uploads/phone.webp', 'thumbSrc' => 'https://example.test/uploads/thumb.webp')), 'showcaseMedia' => array(array('type' => 'video', 'ratio' => 0.5625, 'src' => 'https://example.test/uploads/current-video.mp4', 'poster' => 'https://example.test/uploads/current-poster.webp')));
$GLOBALS['product']['cataloguePdf'] = 'https://example.test/uploads/current.pdf';
$GLOBALS['product']['storageNotes'] = 'Current storage note';
$GLOBALS['product']['bodySlots']['summaryHtml'] = '<section class="lux-product-summary-table"><table><tr><th>Current summary</th><td>Authored detail</td></tr></table></section>';
$GLOBALS['product']['videoUrls'] = array('https://example.test/uploads/own-film.mp4');
$GLOBALS['product']['videoPosters'] = array('https://example.test/uploads/own-film.mp4' => 'https://example.test/uploads/own-film-poster.webp');
foreach (array('zh', 'en') as $lang) {
    ob_start(); $ok = luxureat_render_product_detail($lang . '-current', $lang); $html = ob_get_clean();
    check(strpos($html, 'Current storage note') < strpos($html, 'Authored detail') && substr_count($html, 'Authored detail') === 1);
    check(str_contains($html, 'href="#lux-product-information"') && substr_count($html, 'class="lux-product-summary-rule"') === 1);
    check(strpos($html, 'lux-product-summary-rule') < strpos($html, 'Authored detail'));
    check(str_contains($html, 'data-product-compare="' . $lang . '-current"') && str_contains($html, 'data-compare-inline-open hidden'));
    check($ok && str_contains($html, '<h3>Current WP body 更新</h3>'));
    preg_match_all('/<video[^>]*>/', $html, $videos);
    check(count($videos[0]) > 1 && str_contains(implode('', $videos[0]), 'own-film-poster.webp') && !str_contains(implode('', $videos[0]), 'current-cover.webp') && !str_contains(implode('', $videos[0]), 'controls'));
    check($GLOBALS['responsive_calls'] === ($lang === 'zh' ? 1 : 2));
    check(str_contains($html, 'class="lux-product-nutrition"') && str_contains($html, '250 kcal; Salt &lt; 4 g'));
    check(str_contains($html, 'href="https://example.test/' . ($lang === 'en' ? 'en/' : '') . 'blog/caviar-after-opening/"'));
    check(!str_contains($html, '/zh/blog/') && !str_contains($html, '/assets/media/'));
    foreach (array('desktop.webp', 'phone.webp', 'thumb.webp', 'current-video.mp4', 'current-poster.webp', 'current.pdf') as $file) check(str_contains($html, '/uploads/' . $file));
    check(str_contains($html, '--lux-media-ratio: 0.5625; flex-grow: 0.5625; aspect-ratio: 0.5625'));
}
unset($GLOBALS['product']['cataloguePdf']);
ob_start(); luxureat_render_product_detail('en-current', 'en'); $no_pdf = ob_get_clean();
check(str_contains($no_pdf, '#lux-product-information'));
$saved_summary = $GLOBALS['product']['bodySlots']['summaryHtml'];
$GLOBALS['product']['bodySlots']['summaryHtml'] = '';
ob_start(); luxureat_render_product_detail('en-current', 'en'); $without_summary = ob_get_clean();
check(!str_contains($without_summary, '#lux-product-information') && !str_contains($without_summary, 'lux-product-summary-rule'));
$GLOBALS['product']['bodySlots']['summaryHtml'] = $saved_summary;
$GLOBALS['missing'] = true;
ob_start(); $ok = luxureat_render_product_detail('en-current', 'en'); $html = ob_get_clean();
check(!$ok && str_contains($html, 'Content is temporarily unavailable.') && !str_contains($html, 'Keep current text'));
echo "PASS native product template reads current WP prose/nutrition/media roles, keeps URL language prefixes/ratios and shows explicit missing-content state.\n";
