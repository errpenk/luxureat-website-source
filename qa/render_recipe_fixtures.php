<?php
// Historical import records are fixtures; production resolves the live WordPress attachment IDs.
define('ABSPATH', __DIR__);
$theme = $argv[1];
class WP_Error {}
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action(...$args) {}
function get_post($id) { return $GLOBALS['attachments'][$id]; }
function get_post_meta($id, $key, $single = true) { return $GLOBALS['meta'][$key] ?? ''; }
function get_post_mime_type($post) { return 'video/mp4'; }
function wp_get_attachment_url($id) { return $GLOBALS['urls'][$id]; }
function get_the_title($post) { return 'Fixture recipe'; }
function get_the_excerpt($post) { return ''; }
function get_the_post_thumbnail_url(...$args) { return '/assets/fixture-cover.webp'; }
function luxureat_origin_upload_images($v) { return $v; }
function esc_html($v) { return htmlspecialchars((string) $v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function esc_attr($v) { return esc_html($v); }
function esc_url($v) { return esc_attr($v); }
function luxureat_cms_post(...$args) { return (object) array('ID' => 999, 'post_status' => 'publish', 'post_password' => ''); }
require $theme . '/content-runtime.php';
require $theme . '/recipe-runtime.php';
$result = array(); $next = 0;
foreach (json_decode(file_get_contents($theme . '/recipe-presentation-manifest.json'), true)['records'] as $row) {
    $data = $row['data'];
    $attachment = function ($url) use (&$next) {
        $id = ++$next; $GLOBALS['urls'][$id] = str_replace('__LUX_MEDIA__', '/assets/', $url);
        $GLOBALS['attachments'][$id] = (object) array('ID' => $id, 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_password' => ''); return $id;
    };
    if (isset($data['video'])) $data['video']['attachmentId'] = $attachment($data['video']['src']);
    $data['extraVideoIds'] = array_map($attachment, $data['extraVideos'] ?? array());
    $GLOBALS['meta'] = array('_luxureat_recipe_data' => json_encode($data), '_luxureat_lang' => $row['lang'], '_luxureat_source_id' => $row['id']);
    $result[$row['lang'] . '/' . substr($row['id'], strlen($row['lang'] . '-recipe-')) . '.php'] = luxureat_cms_recipe_media($row['id'], '/assets/fixture-cover.webp')['video'];
}
echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
