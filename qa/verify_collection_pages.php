<?php
define('ABSPATH', __DIR__);
$meta = array(); $posts = array();
function add_action(...$args) {}
function get_post_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function luxureat_cms_posts($kind) { return $GLOBALS['posts']; }
function luxureat_blog_metadata($post) { return get_post_meta($post->ID, '_luxureat_blog_data', true); }
function get_post_thumbnail_id($id) { return $id + 10; }
function luxureat_product_attachment_url($id, $type) { return 'https://example.test/uploads/current-' . $id . '.webp'; }
function luxureat_static_url($route) { return 'https://example.test/' . $route . '/'; }
function wp_make_link_relative($url) { return parse_url($url, PHP_URL_PATH); }
function esc_url($s) { return $s; }
function esc_attr($s) { return htmlspecialchars($s, ENT_QUOTES); }
function esc_html($s) { return htmlspecialchars($s, ENT_QUOTES); }
class WP_Error {}
function is_wp_error($v) { return $v instanceof WP_Error; }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../scripts/templates/collection-pages.php';
foreach (luxureat_collection_manifest() as $r) {
    check(hash('sha256', $r['body']) === $r['sha256'] && count($r['order']) === 2, 'Exact audited introductions and original card identities');
    check(!str_contains($r['body'], '/assets/media/') && !str_contains($r['body'], 'data-reader-open'), 'No duplicated article cards or theme photos in page body');
}
$page = (object) array('ID'=>100);
$meta[100] = array('_luxureat_lang'=>'en', '_luxureat_collection'=>array('topic'=>'tartare', 'order'=>array('en-academy-two', 'en-academy-one'), 'manual'=>'keep'));
foreach (array(1=>'one', 2=>'two', 3=>'new') as $id=>$slug) {
    $posts[] = (object) array('ID'=>$id, 'post_status'=>'publish', 'post_password'=>'', 'post_title'=>'Current ' . $slug, 'post_excerpt'=>'Current summary ' . $slug, 'post_date'=>'2026-12-07', 'menu_order'=>0);
    $meta[$id] = array('_luxureat_lang'=>'en', '_luxureat_source_id'=>'en-academy-' . $slug, '_luxureat_route'=>'en/blog/' . $slug, '_luxureat_blog_data'=>array('topic'=>'tartare', 'sourceOrder'=>$id));
}
$body = '<h1>Native page introduction</h1><div class="lux-academy-list"><!-- lux:collection-items --></div>';
$html = luxureat_collection_content($page, $body);
check(substr_count($html, '<article') === 3 && strpos($html, 'Current two') < strpos($html, 'Current one') && strpos($html, 'Current one') < strpos($html, 'Current new'), 'Native explicit order plus newly matching articles');
check(str_contains($html, '/uploads/current-12.webp') && str_contains($html, 'Current summary two') && !str_contains($html, '/assets/'), 'Current cover/title/summary only');
check(luxureat_collection_content($page, '') === '' && luxureat_collection_content($page, '<p>Native custom body</p>') === '<p>Native custom body</p>', 'Empty and manually changed bodies never refilled');
$posts[0]->post_status = 'draft'; $posts[1]->post_password = 'protected'; $meta[3]['_luxureat_lang'] = 'zh';
check(!str_contains(luxureat_collection_content($page, $body), '<article'), 'Draft, password and other language excluded');
$next = luxureat_collection_editor_data($page, array('topic'=>'', 'order'=>''));
check($next['topic'] === '' && $next['order'] === array() && $next['manual'] === 'keep', 'Intentional clearing and unrelated native fields preserved');
check(is_wp_error(luxureat_collection_editor_data($page, array('topic'=>'tartare', 'order'=>'zh-academy-one'))), 'Wrong language order rejected');
check(is_wp_error(luxureat_collection_editor_data($page, array('topic'=>'<script>', 'order'=>''))), 'Unsafe topic rejected');
echo "PASS two native collections: current article fields/media, native ordering, new matching posts, empty bodies, public/language isolation and editor validation.\n";
