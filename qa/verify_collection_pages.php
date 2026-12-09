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
function luxureat_static_seo_catalog() { return $GLOBALS['catalog'] ?? array(); }
function metadata_exists($type, $id, $key) { return array_key_exists($key, $GLOBALS['meta'][$id] ?? array()); }
function luxureat_content_route_available($route) { return !in_array($route, $GLOBALS['unavailable'] ?? array(), true); }
function get_the_title($id) { return $GLOBALS['titles'][$id] ?? ''; }
class WP_Error {}
function is_wp_error($v) { return $v instanceof WP_Error; }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../theme/collection-pages.php';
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
$meta[100]['_luxureat_migration_route'] = 'en/blog';
$catalog = array(); $titles = array();
foreach (array('en/blog/new'=>'blog', 'en/blog/topic'=>'page', 'en/blog/unavailable'=>'blog', 'en/blog/noindex'=>'blog', 'blog/other-language'=>'blog', 'en/news/other-kind'=>'news') as $route=>$kind) {
    $id = count($catalog) + 10;
    $catalog[$route] = array('native_id'=>$id, 'cms_kind'=>$kind, 'lang'=>str_starts_with($route, 'en/') ? 'en' : 'zh', 'indexable'=>!str_contains($route, 'noindex'));
    $titles[$id] = $kind === 'page' ? 'English · Current topic' : 'Current <title> & text';
    if ($kind === 'page') $meta[$id]['_luxureat_collection'] = array('topic'=>'test');
}
$unavailable = array('en/blog/unavailable');
$fallback = '<p>Keep this introduction.</p><nav class="other lux-static-detail-links" aria-label="All"><ul><li><h3><a href="/deleted/">Deleted title</a></h3></li></ul></nav><aside>Keep this layout.</aside>';
$updated = luxureat_collection_detail_links($page, $fallback);
check(substr_count($updated, '<a ') === 2 && str_contains($updated, '/en/blog/new/') && str_contains($updated, 'Current topic'), 'Current articles and native topic pages are discoverable before JavaScript');
check(str_contains($updated, 'Current &lt;title&gt; &amp; text') && !str_contains($updated, 'English ·') && !str_contains($updated, 'Deleted title'), 'Current titles escaped, internal language prefix removed, stale content removed');
check(str_starts_with($updated, '<p>Keep this introduction.</p><nav class="other lux-static-detail-links" aria-label="All">') && str_ends_with($updated, '</nav><aside>Keep this layout.</aside>'), 'Original navigation attributes, surrounding prose and layout preserved');
check(str_contains($updated, '<li><h3><a ') && luxureat_collection_detail_links($page, $updated) === $updated, 'Original heading wrapper preserved and rendering is idempotent');
$catalog = array();
check(!str_contains(luxureat_collection_detail_links($page, $fallback), '<a '), 'An empty current catalog never revives old fallback links');
check(luxureat_collection_detail_links($page, '') === '' && luxureat_collection_detail_links($page, '<p>Custom body without a list.</p>') === '<p>Custom body without a list.</p>', 'Cleared or removed lists stay removed');
$meta[100]['_luxureat_migration_route'] = 'en/about-us';
check(luxureat_collection_detail_links($page, $fallback) === $fallback, 'Other page types are untouched');
echo "PASS two native collections: current article fields/media, native ordering, new matching posts, empty bodies, public/language isolation and editor validation.\n";
echo "PASS initial detail links follow the current public catalog, include topic hubs, remove stale/private/noindex/other-language links, and preserve the original layout.\n";
