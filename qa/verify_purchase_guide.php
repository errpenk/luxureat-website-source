<?php
define('ABSPATH', __DIR__);
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
function add_action() {}
function add_filter() {}
function get_post_stati() { return array_fill_keys(array('publish', 'private', 'draft', 'trash'), true); }
function get_posts($args) {
    check($args['post_type'] === 'wp_block', 'Look up the native pattern');
    return array_values(array_filter($GLOBALS['patterns'], function ($p) use ($args) {
        return $p->post_title === $args['title'] && in_array($p->post_status, $args['post_status'], true);
    }));
}
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_post_meta($id, $key) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function get_the_title($post) { return $post->post_title; }
function get_post_thumbnail_id($post) { return $post->cover; }
function luxureat_static_seo_catalog() { return $GLOBALS['catalog']; }
function luxureat_static_url($route) { return 'https://example.test/' . $route . '/'; }
function luxureat_cms_post($source) { return get_post($GLOBALS['sources'][$source] ?? 0); }
function luxureat_migration_pages() { return $GLOBALS['pages']; }
function get_option() { return array_keys($GLOBALS['pages']); }
function get_template_directory_uri() { return 'https://example.test/theme'; }
function luxureat_asset_version() { return 'fixture'; }
function wp_strip_all_tags($html) { return strip_tags($html); }
function parse_blocks($body) { return json_decode($body, true) ?? array(); }
class WP_HTML_Tag_Processor {
    private $html;
    function __construct($html) { $this->html = $html; }
    function next_tag($name) { return stripos($this->html, '<' . $name . ' ') !== false; }
    function get_attribute($name) { return preg_match('/' . $name . '="([^"]*)"/', $this->html, $m) ? $m[1] : null; }
}
class WP_Error {}
function is_wp_error($value) { return $value instanceof WP_Error; }
function get_post_mime_type($post) { return $post->mime; }
function wp_get_attachment_image_url($id, $size) {
    if ($size === 'medium_large' && isset($GLOBALS['variant'])) return $GLOBALS['variant'];
    return "/uploads/$id-$size.webp";
}
function wp_get_original_image_url($id) { return wp_get_attachment_image_url($id, 'full'); }
function luxureat_origin_upload_images($url) { return $url; }
function _prime_post_caches($ids, $terms, $meta) { $GLOBALS['batches'][] = array_values($ids); }

// Keep the real route, product and attachment visibility checks in the test.
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/purchase-guide.php';

function paragraph($role, $text) {
    return array('blockName'=>'core/paragraph', 'attrs'=>array('className'=>"test guide-$role"), 'innerHTML'=>"<p>$text</p>");
}
function picture($role, $id) {
    return array('blockName'=>'core/image', 'attrs'=>array('className'=>"guide-$role", 'id'=>$id),
        'innerHTML'=>"<img src=\"/stale.webp\" alt=\"$role fixture\">");
}
function fixture($id, $title, $type = 'post') {
    return (object) array('ID'=>$id, 'post_type'=>$type, 'post_title'=>$title, 'post_status'=>'publish', 'post_password'=>'', 'post_content'=>'');
}
foreach (array(1, 2, 3, 4, 5) as $id) {
    $posts[$id] = fixture($id, 'Image', 'attachment');
    $posts[$id]->mime = 'image/webp';
    $posts[$id]->post_status = 'inherit';
}
foreach (array('zh'=>11, 'en'=>21) as $lang=>$id) {
    $other = $lang === 'zh' ? 21 : 11;
    $patterns[$lang] = fixture($id + 30, 'LuxurEat Purchase Guide ' . strtoupper($lang), 'wp_block');
    $blocks[$lang] = array(
        paragraph('title', "<b>$lang</b> &amp; test"), paragraph('intro', "Intro $lang"),
        picture('photo', 1), picture('logo', 2), picture('partner', 3),
        paragraph('flavor', "Group $lang"), paragraph("item-$id", "Note $lang"),
        paragraph("item-$other", 'Wrong language'), paragraph('item-99', 'Missing post')
    );
    $patterns[$lang]->post_content = json_encode($blocks[$lang]);
    $posts[$id] = fixture($id, "Product $lang");
    $posts[$id]->cover = 4;
    $route = "$lang/product/sample";
    $sources["$lang-sample"] = $id;
    $meta[$id] = array('_luxureat_route'=>$route, '_luxureat_lang'=>$lang, '_luxureat_source_id'=>"$lang-sample",
        '_luxureat_product_data'=>'{"id":"sample"}');
    $catalog[$route] = array('native_id'=>$id, 'cms_source'=>"$lang-sample", 'cms_kind'=>'product', 'brand'=>'Example', 'lang'=>$lang);
    foreach (array('contact', 'cooperation') as $page) {
        $pages["$lang/$page"] = fixture($id + ($page === 'contact' ? 1 : 2), 'Page', 'page');
        $catalog["$lang/$page"] = array('cms_kind'=>'page', 'cms_source'=>"$lang/$page");
    }
}
foreach (array('zh','en') as $lang) {
    $guide = luxureat_purchase_guide($lang);
    check($guide['lang'] === $lang && $guide['title'] === "$lang & test" && $guide['intro'] === "Intro $lang", 'Localized plain text');
    check($guide['photo'] === array('src'=>'/uploads/1-full.webp', 'alt'=>'photo fixture', 'mobile'=>'/uploads/1-medium_large.webp') &&
        $guide['logo']['src'] === '/uploads/2-medium.webp' && $guide['partner']['src'] === '/uploads/3-medium.webp', 'Resolve current attachments by ID');
    check($guide['contact'] === luxureat_static_url("$lang/contact") && $guide['cooperation'] === luxureat_static_url("$lang/cooperation"), 'Localized destinations');
    check(count($guide['groups']) === 1 && count($guide['groups'][0]['items']) === 1 && $guide['groups'][0]['label'] === "Group $lang", 'Exclude missing and wrong-language products');
    $item = $guide['groups'][0]['items'][0];
    check($item['title'] === "Product $lang" && $item['description'] === "Note $lang" && $item['brand'] === 'Example' &&
        $item['url'] === luxureat_static_url("$lang/product/sample") && $item['image'] === '/uploads/4-medium.webp', 'Current native product fields');
}
check($batches === array(array(1,2,3,4), array(1,2,3,4)), 'Prime the visible media once per guide');
foreach (array(false, '/uploads/1-full.webp') as $variant) {
    $photo = luxureat_purchase_guide('zh')['photo'];
    check($photo === array('src'=>'/uploads/1-full.webp', 'alt'=>'photo fixture'), 'No separate candidate when the attachment lacks a phone size');
}
unset($variant);
check(luxureat_purchase_guide('de') === null, 'No language fallback');

foreach (array($patterns['zh'], $posts[11], $posts[1], $posts[4]) as $record) {
    $before = $record->post_status;
    foreach (array('private', 'draft', 'trash') as $status) {
        $record->post_status = $status;
        check(luxureat_purchase_guide('zh') === null, "Reject $status record " . $record->ID);
    }
    $record->post_status = $before;
    $record->post_password = 'protected';
    check(luxureat_purchase_guide('zh') === null, 'Reject password protection');
    $record->post_password = '';
}
foreach (array(1, 2, 3, 4, 11) as $id) {
    $saved = $posts[$id];
    unset($posts[$id]);
    check(luxureat_purchase_guide('zh') === null, "Reject deleted record $id");
    $posts[$id] = $saved;
}
$meta[11]['_luxureat_product_data'] = '{}';
check(luxureat_purchase_guide('zh') === null, 'Invalid product no longer available on its route');
$meta[11]['_luxureat_product_data'] = '{"id":"sample"}';
$identity = $catalog['zh/product/sample'];
foreach (array('lang'=>'en', 'native_id'=>21, 'cms_kind'=>'blog') as $key=>$wrong) {
    $catalog['zh/product/sample'][$key] = $wrong;
    check(luxureat_purchase_guide('zh') === null, "Reject mismatched route $key");
    $catalog['zh/product/sample'] = $identity;
}
$posts[4]->mime = 'video/mp4';
check(luxureat_purchase_guide('zh') === null, 'No video in the product image slot');
$posts[4]->mime = 'image/webp';
$posts[11]->cover = 0;
check(luxureat_purchase_guide('zh') === null, 'Clearing the thumbnail removes the product');
$posts[11]->cover = 5;
$posts[11]->post_title = 'Updated';
$pages['zh/contact']->post_status = 'draft';
$changed = luxureat_purchase_guide('zh');
check(!isset($changed['contact']) && isset($changed['cooperation']), 'Withhold an unpublished destination');
check($changed['groups'][0]['items'][0]['title'] === 'Updated' && $changed['groups'][0]['items'][0]['image'] === '/uploads/5-medium.webp', 'No stale product data');
foreach (range(0, 6) as $field) {
    $patterns['zh']->post_content = json_encode(array_diff_key($blocks['zh'], array($field=>true)));
    check(luxureat_purchase_guide('zh') === null, "Missing field $field, no fallback");
}
$patterns['zh']->post_content = json_encode($blocks['zh']);
$patterns['duplicate'] = clone $patterns['zh'];
check(luxureat_purchase_guide('zh') === null, 'Ambiguous pattern');
unset($patterns['zh'], $patterns['duplicate']);
check(luxureat_purchase_guide('zh') === null && luxureat_purchase_guide('en') !== null, 'No cross-language fallback after deletion');
echo "PASS localized purchase guide, native media, current products, visibility and language isolation.\n";
