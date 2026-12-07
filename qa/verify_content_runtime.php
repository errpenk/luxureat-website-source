<?php
define('ABSPATH', __DIR__);
class WP_Error {
    public function __construct(public $code, public $message, public $data = null) {}
}
class WP_REST_Response {
    public $headers = array();
    public function __construct(public $data) {}
    public function header($name, $value) { $this->headers[$name] = $value; }
}
function add_action($name, $callback, ...$args) { $GLOBALS['hooks'][$name][] = $callback; }
function get_post($id) { return $GLOBALS['cache_posts'][$id] ?? null; }
function wp_cache_clear_cache() { $GLOBALS['purges'] = ($GLOBALS['purges'] ?? 0) + 1; }
function get_post_meta($id, $key, $single) {
    if (isset($GLOBALS['meta'][$id][$key])) return $GLOBALS['meta'][$id][$key];
    return $key === '_luxureat_blog_data' ? json_encode(array('slug' => 'test', 'column' => 'Culture', 'cmsHtml' => 'Forbidden body', 'title' => 'Forbidden title')) : '';
}
function luxureat_cms_posts($kind) { return $GLOBALS['posts'][$kind] ?? array(); }
function luxureat_migration_pages() { return $GLOBALS['pages'] ?? array(); }
function get_option($key, $default) { return array('en/page-live', 'en/page-draft'); }
function wp_strip_all_tags($value, $breaks = false) { return trim(strip_tags($value)); }
function luxureat_static_url($path, $suffix = '') { return 'https://example.test/' . $path . '/' . $suffix; }
function luxureat_static_seo_catalog() { return array('en/blog/test' => array('cms_kind' => 'blog', 'cms_source' => 'en-academy-test', 'lang' => 'en')); }
function luxureat_cms_post($id, $lang, $kind) {
    $post = $GLOBALS['post'];
    return $id === 'en-academy-test' && $lang === 'en' && $kind === 'blog' ? $post : null;
}
function get_the_date($format, $post) { return '2026-12-07'; }
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url(...$args) { return false; }
function luxureat_origin_upload_images($value) { return $value; }
function apply_filters($name, $value) { return $value; }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
require __DIR__ . '/../scripts/templates/content-runtime.php';
function check($value) { if (!$value) throw new RuntimeException('Runtime content assertion failed'); }
$request = array('source' => 'en-academy-test', 'kind' => 'blog', 'lang' => 'en');
$GLOBALS['post'] = (object) array('ID' => 1, 'menu_order' => 0, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Edited &amp; current', 'post_excerpt' => 'Current summary', 'post_content' => '<h2>Current body</h2>');
$response = luxureat_content_body($request);
check($response instanceof WP_REST_Response && $response->data['title'] === 'Edited & current');
check($response->data['column'] === 'Culture' && $response->data['title'] !== 'Forbidden title');
check($response->data['cmsHtml'] === '<h2>Current body</h2>' && $response->headers['Cache-Control'] === 'no-store');
foreach (array('draft', 'private', 'trash', 'future') as $status) {
    $GLOBALS['post']->post_status = $status;
    check(luxureat_content_body($request)->data['status'] === 404);
}
$GLOBALS['post']->post_status = 'publish';
$GLOBALS['post']->post_password = 'protected';
check(luxureat_content_body($request)->data['status'] === 404);
$GLOBALS['post']->post_password = '';
check(luxureat_content_body(array_merge($request, array('lang' => 'zh')))->data['status'] === 404);
check(luxureat_content_body(array_merge($request, array('source' => 'other')))->data['status'] === 404);
$GLOBALS['post']->post_content = '';
check(luxureat_content_body($request)->data['cmsHtml'] === '');
$GLOBALS['post']->post_content = '<h2>Current body</h2>';
$GLOBALS['meta'][1] = array('_luxureat_lang' => 'en', '_luxureat_source_id' => 'en-academy-test', '_luxureat_route' => 'en/blog/test');
$GLOBALS['posts']['blog'] = array($GLOBALS['post']);
$GLOBALS['pages']['en/page-live'] = clone $GLOBALS['post'];
$GLOBALS['pages']['en/page-live']->ID = 2;
$GLOBALS['pages']['en/page-draft'] = clone $GLOBALS['post'];
$GLOBALS['pages']['en/page-draft']->post_status = 'draft';
$GLOBALS['pages']['en/page-disabled'] = clone $GLOBALS['post'];
check(count(luxureat_content_search(array('lang' => 'en'))->data) === 2);
check(count(luxureat_content_search(array('lang' => 'zh'))->data) === 0);
$index = luxureat_academy_data('en');
check($index['order'] === array('test') && $index['articles']->{'en-academy-test'}['title'] === 'Edited & current');
check(!isset($index['articles']->{'en-academy-test'}['cmsHtml']));
check(luxureat_content_route_available('en/blog/test') === true);
foreach (array('draft', 'private', 'trash', 'future') as $status) {
    $GLOBALS['post']->post_status = $status;
    check(count(luxureat_content_search(array('lang' => 'en'))->data) === 1);
    check(luxureat_content_route_available('en/blog/test') === false);
}
$GLOBALS['post']->post_status = 'publish';
$GLOBALS['post']->post_password = 'protected';
check(count(luxureat_content_search(array('lang' => 'en'))->data) === 1);
check(luxureat_content_route_available('en/blog/test') === false);
echo "PASS current public body/search fields, route availability, language/status/password isolation, enabled pages, body-free index and no-store.\n";

$GLOBALS['cache_posts'] = array(90 => (object) array('post_type' => 'revision'), 91 => (object) array('post_type' => 'post'), 92 => (object) array('post_type' => 'attachment'));
luxureat_content_changed(90); luxureat_content_changed(91);
check(empty($GLOBALS['hooks']['shutdown']));
luxureat_content_changed(92); luxureat_content_changed(92);
check(count($GLOBALS['hooks']['shutdown']) === 1);
($GLOBALS['hooks']['shutdown'][0])();
check($GLOBALS['purges'] === 1);
foreach (array('clean_post_cache', 'before_delete_post', 'added_post_meta', 'updated_post_meta', 'deleted_post_meta') as $hook) check(count($GLOBALS['hooks'][$hook]) === 1);
echo "PASS shared-route cache purge queued once after content/media changes; revisions ignored.\n";

$GLOBALS['meta'][3] = array('_luxureat_lang' => 'en', '_luxureat_blog_data' => json_encode(array('slug' => 'kept-route', 'sourceOrder' => 17, 'wideCover' => true, 'column' => 'Existing column', 'custom_field' => 'Existing manual value')));
$editor_post = (object) array('ID' => 3);
$edited = luxureat_blog_editor_data($editor_post, array('column' => '<b>Updated column</b>', 'related' => 'en-academy-one, en-academy-two en-academy-one'));
check($edited['column'] === 'Updated column' && $edited['related'] === array('en-academy-one', 'en-academy-two'));
check($edited['slug'] === 'kept-route' && $edited['sourceOrder'] === 17 && $edited['wideCover'] === true && $edited['custom_field'] === 'Existing manual value');
check(luxureat_blog_editor_data($editor_post, array('related' => 'zh-academy-other')) instanceof WP_Error);
check(luxureat_blog_editor_data($editor_post, array('column' => array('unexpected'))) instanceof WP_Error);
$cleared = luxureat_blog_editor_data($editor_post, array('column' => '', 'related' => ''));
check($cleared['column'] === '' && $cleared['related'] === array());
echo "PASS blog editor preserves identity/order/manual fields; validates same-language related IDs; supports intentional empty fields.\n";
