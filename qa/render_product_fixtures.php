<?php
// Historical import records are test fixtures; production renders live WordPress records.
define('ABSPATH', __DIR__);
$theme = $argv[1];
class WP_Error {}
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action(...$args) {}
function luxureat_origin_upload_images($v) { return $v; }
function luxureat_cms_post(...$args) { return (object) array('ID' => 1); }
function get_post_thumbnail_id($id) { return 1; }
function wp_get_attachment_image(...$args) { return '<img src="' . esc_url($GLOBALS['fixture']['image']) . '">'; }
function esc_html($v) { return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function esc_attr($v) { return esc_html($v); }
function esc_url($v) { return esc_attr($v); }
function wp_json_encode($v) { return json_encode($v); }
function selected($a, $b, $echo = true) { return $a === $b ? ' selected="selected"' : ''; }
function luxureat_static_url($path) { return '/' . preg_replace('~^zh/?~', '', $path) . '/'; }
class WP_REST_Response { public function __construct(public $data) {} }
function luxureat_content_body($request) { return $GLOBALS['fixture_response']; }
$runtime = file_get_contents($theme . '/content-runtime.php');
$start = strpos($runtime, 'function luxureat_product_body_slots(');
$end = strpos($runtime, "\nfunction luxureat_product_record(", $start);
eval(substr($runtime, $start, $end - $start));
require $theme . '/product-detail.php';
$result = array();
foreach (json_decode(file_get_contents($theme . '/content-seed-manifest.json'), true)['records'] as $row) {
    if ($row['kind'] !== 'product') continue;
    $product = $row['data'];
    $product = json_decode(str_replace('__LUX_MEDIA__', '/assets/', json_encode($product)), true);
    $product['bodySlots'] = luxureat_product_body_slots($row['body'], array($row['excerpt']));
    $GLOBALS['fixture'] = $product;
    $GLOBALS['fixture_response'] = new WP_REST_Response(array('product' => $product));
    ob_start(); luxureat_render_product_detail($row['id'], $row['lang']);
    $result[$row['lang'] . '/' . $product['id'] . '.php'] = ob_get_clean();
}
echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
