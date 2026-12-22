<?php
define('ABSPATH', __DIR__);
class WP_Error { public function __construct(public $code, public $message, public $data = null) {} }
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action(...$args) {}
function add_filter($hook, $callback, ...$args) { $GLOBALS['filters'][$hook] = $callback; }
function current_user_can(...$args) { return $GLOBALS['can_edit'] ?? true; }
function update_post_meta($id, $key, $value) { $GLOBALS['meta'][$id][$key] = $value; }
function esc_attr($value) { return htmlspecialchars((string) $value, ENT_QUOTES); }
function esc_html($value) { return esc_attr($value); }
function selected($current, $value, $echo = true) { return $current === $value ? ' selected' : ''; }
function get_post_meta($id, $key, $single) { return $key === '_luxureat_document_language' ? ($GLOBALS['meta'][$id][$key] ?? '') : $GLOBALS['raw']; }
function _prime_post_caches($ids, $terms, $meta) { $GLOBALS['primed'] = $ids; check(!$terms && $meta); }
function get_post($id) { return $GLOBALS['attachments'][$id] ?? null; }
function get_post_mime_type($post) { return (is_object($post) ? $post : get_post($post))->post_mime_type; }
function get_post_thumbnail_id($id) { return $GLOBALS['video_cover'] ?? 1; }
function wp_get_attachment_url($id) { return 'https://example.test/uploads/current-' . $id; }
function wp_get_original_image_url($id) { return wp_get_attachment_url($id); }
function luxureat_origin_upload_images($url) { return $url; }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
function sanitize_text_field($v) { return sanitize_textarea_field($v); }
function esc_url_raw($v, $types) { return $v; }
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/product-editor.php';
function check($ok) { if (!$ok) throw new RuntimeException('Product editor assertion failed.'); }
foreach (array(1 => 'image/webp', 2 => 'video/mp4', 3 => 'application/pdf', 4 => 'image/webp') as $id => $mime) $GLOBALS['attachments'][$id] = (object) array('ID' => $id, 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_password' => '', 'post_mime_type' => $mime);
$post = (object) array('ID' => 50);
$old = array('id' => 'current', 'custom' => 'Manual value', 'image' => 'old-cover', 'gallery' => array('old-cover', 'old-second'), 'galleryAlts' => array('Original ALT'), 'showcaseMedia' => array(array('type' => 'video', 'ratio' => 1.777778, 'src' => 'old-video', 'poster' => 'old-poster', 'custom' => 'Keep media custom field')), 'mediaAttachmentIds' => array('gallery/0' => 1, 'gallery/1' => 4, 'showcaseMedia/0/src' => 2, 'showcaseMedia/0/poster' => 1), 'formats' => array(array('id' => 'small', 'label' => '10 g', 'details' => 'Old', 'custom' => 'Keep format field')), 'defaultFormat' => 'small', 'relatedContent' => array('title' => 'Guides', 'links' => array(array('Old label', '/en/blog/old/')), 'custom' => 'Keep related field'));
$GLOBALS['raw'] = json_encode($old);
$input = array('order' => '-1', 'cardDesc' => 'Edited card', 'groups' => array('gallery' => '1', 'showcaseMedia' => '1', 'relatedGuideLinks' => '1'), 'gallery' => array(array('_key' => '1', 'src' => '4', 'alt' => 'Per-use ALT'), array('_key' => '0', 'src' => '1', 'alt' => '')), 'showcaseMedia' => array(array('_key' => '0', 'type' => 'video', 'src' => '2', 'poster' => '4', 'ratio' => '0.5625', 'alt' => '')), 'relatedGuideLinks' => array(array('_key' => '0', 'label' => 'Current link', 'href' => '/en/blog/current/#section')), 'cataloguePdf' => array(array('src' => '3')));
$edited = luxureat_product_editor_data($post, $input);
check(!is_wp_error($edited) && $edited['custom'] === $old['custom'] && $edited['formats'] === $old['formats']);
check($edited['order'] === -1 && $edited['galleryIds'] === array(4, 1) && $edited['galleryAlts'] === array('Per-use ALT'));
check($edited['mediaAttachmentIds']['gallery/0'] === 4 && $edited['gallery'][0] === wp_get_attachment_url(4));
check($edited['showcaseMedia'][0]['custom'] === 'Keep media custom field' && $edited['showcaseMedia'][0]['ratio'] === 0.5625 && $edited['showcaseMedia'][0]['poster'] === wp_get_attachment_url(4));
check($edited['relatedContent']['links'] === array(array('Current link', '/en/blog/current/#section')) && $edited['relatedContent']['custom'] === 'Keep related field');
check($edited['cataloguePdf'] === wp_get_attachment_url(3));
$follow = luxureat_product_editor_data($post, $input + array('followCover' => '1'));
check(!isset($follow['galleryIds']) && $follow['gallery'][0] === 'old-cover');
foreach (array(array('order' => '2.5'), array('order' => '99999999999'), array('amount' => '-1'), array('categories' => '../bad'), array('groups' => 'bad'), array('cataloguePdf' => array(array('src' => '1'))), array('defaultFormat' => 'missing')) as $bad) check(is_wp_error(luxureat_product_editor_data($post, $bad)));
foreach (array('javascript:alert(1)', '//evil.test/', "/en/\nunsafe", '/en/\\unsafe') as $url) {
    $bad = $input; $bad['relatedGuideLinks'][0]['href'] = $url; check(is_wp_error(luxureat_product_editor_data($post, $bad)));
}
foreach (array('0', '-1', 'NaN') as $ratio) { $bad = $input; $bad['showcaseMedia'][0]['ratio'] = $ratio; check(is_wp_error(luxureat_product_editor_data($post, $bad))); }
$bad = $input; $bad['showcaseMedia'][0]['src'] = '1'; check(is_wp_error(luxureat_product_editor_data($post, $bad)));
$bad = $input; $bad['gallery'][] = $bad['gallery'][0]; check(is_wp_error(luxureat_product_editor_data($post, $bad)));
$empty = luxureat_product_editor_data($post, array('groups' => array('showcaseMedia' => '1'), 'cataloguePdf' => array(array('src' => ''))));
check($empty['showcaseMedia'] === array() && !isset($empty['mediaAttachmentIds']['showcaseMedia/0/src']) && !isset($empty['cataloguePdf']));
check(luxureat_product_attachment_url(4, 'image') === wp_get_attachment_url(4));
$GLOBALS['attachments'][4]->post_status = 'trash'; check(is_wp_error(luxureat_product_attachment_url(4, 'image')));
$GLOBALS['attachments'][4]->post_status = 'inherit'; $GLOBALS['attachments'][4]->post_password = 'protected'; check(is_wp_error(luxureat_product_attachment_url(4, 'image')));
foreach (array(999, array(), -1, '1oops') as $invalid) check(is_wp_error(luxureat_product_attachment_url($invalid, 'image')));
$GLOBALS['raw'] = json_encode($edited);
$resolved = luxureat_product_resolve_media($post, $edited);
$GLOBALS['attachments'][4]->post_password = '';
check(is_wp_error($resolved));
$resolved = luxureat_product_resolve_media($post, $edited, $image_ids);
check(in_array(4, $GLOBALS['primed'], true) && in_array(2, $GLOBALS['primed'], true));
check($image_ids[wp_get_attachment_url(4)] === 4 && $image_ids[wp_get_attachment_url(1)] === 1);
check(!isset($image_ids[wp_get_attachment_url(2)]));
check($resolved['gallery'][0] === wp_get_attachment_url(4));
check($resolved['videoPosters'][wp_get_attachment_url(2)] === wp_get_attachment_url(1));
$GLOBALS['video_cover'] = 999;
check(luxureat_product_resolve_media($post, $edited)['videoPosters'] === array());
$GLOBALS['video_cover'] = 0;
check(luxureat_product_resolve_media($post, $edited)['videoPosters'] === array());
echo "PASS product editor: ordered per-use media, typed image/video/PDF roles, ratio/format/link validation, removals, cover following, unknown manual-field preservation and missing/protected/deleted media rejection.\n";

$save_language = $GLOBALS['filters']['attachment_fields_to_save'];
$fields_language = $GLOBALS['filters']['attachment_fields_to_edit'];
$save_language(array('ID' => 3), array('luxureat_document_language' => 'zh'));
check(luxureat_product_resolve_media($post, $edited)['documentLanguages'] === array('cataloguePdf' => 'zh'));
check(str_contains($fields_language(array(), get_post(3))['luxureat_document_language']['html'], 'value="zh" selected'));
$save_language(array('ID' => 3), array('luxureat_document_language' => 'unsupported'));
check(get_post_meta(3, '_luxureat_document_language', true) === 'zh');
$GLOBALS['can_edit'] = false;
$save_language(array('ID' => 3), array('luxureat_document_language' => 'en'));
check(get_post_meta(3, '_luxureat_document_language', true) === 'zh');
$GLOBALS['can_edit'] = true;
$save_language(array('ID' => 1), array('luxureat_document_language' => 'en'));
check($fields_language(array(), get_post(1)) === array() && get_post_meta(1, '_luxureat_document_language', true) === '');
$save_language(array('ID' => 3), array('luxureat_document_language' => ''));
check(luxureat_product_resolve_media($post, $edited)['documentLanguages'] === array());
echo "PASS PDF language metadata: current WP attachment language, shared references, permission/type validation, clearing and no inference from filenames.\n";
