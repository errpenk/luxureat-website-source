<?php
define('ABSPATH', __DIR__);
require_once __DIR__ . '/../theme/image-cdn.php';
class WP_Error {
    public function __construct(public $code, public $message, public $data = null) {}
}
class WP_REST_Response {
    public $headers = array();
    public $status = 200;
    public function set_status($value) { $this->status = $value; }
    public function set_data($value) { $this->data = $value; }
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
function home_url($path) { return 'https://example.test' . $path; }
function luxureat_static_url($path, $suffix = '') { return 'https://example.test/' . $path . '/' . $suffix; }
function luxureat_static_seo_catalog() { return array('en/page-live'=>array('cms_kind'=>'page','cms_source'=>'en/page-live','lang'=>'en'),'en/page-draft'=>array('cms_kind'=>'page','cms_source'=>'en/page-draft','lang'=>'en'),'en/page-disabled'=>array('cms_kind'=>'page','cms_source'=>'en/page-disabled','lang'=>'en'),'en/blog/test' => array('cms_kind' => 'blog', 'cms_source' => 'en-academy-test', 'lang' => 'en')); }
function luxureat_cms_post($id, $lang, $kind) {
    if (in_array($kind, array('gallery', 'news', 'product'), true)) {
        foreach ($GLOBALS['posts'][$kind] ?? array() as $p) if (get_post_meta($p->ID, '_luxureat_source_id', true) === $id && get_post_meta($p->ID, '_luxureat_lang', true) === $lang) return $p;
        return null;
    }
    $post = $GLOBALS['post'];
    return $id === 'en-academy-test' && $lang === 'en' && $kind === 'blog' ? $post : null;
}
function get_posts($args) {
    check($args['numberposts'] === 1 && $args['post_status'] === 'publish' && $args['has_password'] === false);
    $identity = array_column($args['meta_query'], 'value', 'key');
    $post = luxureat_cms_post($identity['_luxureat_source_id'], $identity['_luxureat_lang'], $identity['_luxureat_kind']);
    return $post ? array($post) : array();
}
function get_the_date($format, $post) { return $format === 'Y年n月j日' ? '2026年12月7日' : '2026-12-07'; }
function get_post_datetime($post) { return new DateTimeImmutable('2026-12-07 00:15:00+08:00'); }
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url($id, $size) { if ($size === 'medium' && $id === 10) return 'https://example.test/phone-thumb.webp'; return $GLOBALS['covers'][$id] ?? false; }
function get_post_thumbnail_id($id) { return isset($GLOBALS['covers'][$id]) ? $id : 0; }
function wp_get_attachment_image($id, $size, $icon, $attributes) { return $id ? '<img src="' . $GLOBALS['covers'][$id] . '" srcset="https://example.test/phone.webp 300w, ' . $GLOBALS['covers'][$id] . ' 1200w" sizes="' . $attributes['sizes'] . '">' : ''; }
function wp_get_attachment_image_srcset($id, $size) { return $id ? 'https://example.test/phone.webp 300w, ' . $GLOBALS['covers'][$id] . ' 768w, https://example.test/large.webp 2000w' : false; }
function esc_url_raw($url) { return preg_match('~^https?://~', $url) ? $url : ''; }
function luxureat_origin_upload_images($value) { return $value; }
function luxureat_native_image_attributes($url) { return $url ? array('id'=>1, 'width'=>1200, 'height'=>800, 'srcset'=>'https://example.test/phone.webp 300w, ' . $url . ' 1200w') : array(); }
function apply_filters($name, $value) { return $value; }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
function sanitize_textarea_field($value) { return trim(strip_tags($value)); }
function is_wp_error($value) { return $value instanceof WP_Error; }
require __DIR__ . '/../theme/content-runtime.php';
function check($value) { if (!$value) throw new RuntimeException('Runtime content assertion failed'); }
$request = array('source' => 'en-academy-test', 'kind' => 'blog', 'lang' => 'en');
$GLOBALS['post'] = (object) array('ID' => 1, 'menu_order' => 0, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Edited &amp; current', 'post_excerpt' => 'Current summary', 'post_content' => '<h2>Current body</h2>');
$response = luxureat_content_body($request);
check($response instanceof WP_REST_Response && $response->data['title'] === 'Edited & current');
check($response->data['column'] === 'Culture' && $response->data['title'] !== 'Forbidden title');
check($response->data['cmsHtml'] === '<h2>Current body</h2>' && $response->headers['Cache-Control'] === 'no-store');
$GLOBALS['covers'][1] = 'https://example.test/current-cover.webp';
$cover_response = luxureat_content_body($request);
check(str_contains($cover_response->data['imageHtml'], 'phone.webp 300w') && str_contains($cover_response->data['imageHtml'], 'auto, '));
// Different blog translations may share a thumbnail but describe it independently.
foreach (['山间的溪流', 'Stream in the hills', ''] as $localized) {
    $GLOBALS['meta'][1]['_luxureat_blog_data'] = json_encode(['coverAlt'=>$localized,'coverCaption'=>'Caption']);
    $localized_cover = luxureat_content_body($request)->data;
    check($localized_cover['imageAlt'] === $localized && $localized_cover['coverCaption'] === 'Caption');
}
unset($GLOBALS['meta'][1]['_luxureat_blog_data']);
unset($GLOBALS['covers'][1]);
check(luxureat_content_body($request)->data['imageHtml'] === '');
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
check(luxureat_content_route_available('en/page-live') && !luxureat_content_route_available('en/page-draft') && !luxureat_content_route_available('en/page-disabled'));
$GLOBALS['pages']['en/page-live']->post_password='protected';check(!luxureat_content_route_available('en/page-live'));$GLOBALS['pages']['en/page-live']->post_password='';
$GLOBALS['pages']['en/page-live']->post_content='<?invalid?>';check(!luxureat_content_route_available('en/page-live') && count(luxureat_content_search(array('lang'=>'en'))->data)===1);
$GLOBALS['pages']['en/page-live']->post_content='';check(luxureat_content_route_available('en/page-live'));$GLOBALS['pages']['en/page-live']->post_content='<h2>Current page body</h2>';

check(count(luxureat_content_search(array('lang' => 'en'))->data) === 2);
check(count(luxureat_content_search(array('lang' => 'zh'))->data) === 0);
$index = luxureat_academy_data('en');
check($index['order'] === array('test') && $index['articles']->{'en-academy-test'}['title'] === 'Edited & current');
check(!isset($index['articles']->{'en-academy-test'}['cmsHtml']));
check($index['articles']->{'en-academy-test'}['imageSrcset'] === '');
$GLOBALS['covers'][1] = 'https://example.test/card.webp';
$card = luxureat_academy_data('en')['articles']->{'en-academy-test'};
check($card['imageSrcset'] === 'https://example.test/phone.webp 300w, https://example.test/card.webp 768w');
unset($GLOBALS['covers'][1]);
check(luxureat_content_route_available('en/blog/test') === true);
$old_guide = '/en/blog/#reader-en-academy-test';
check(luxureat_product_guide_href($old_guide, 'en') === 'https://example.test/en/blog/test/');
check(luxureat_product_guide_href($old_guide, 'zh') === $old_guide);
foreach (array('/en/blog/test/', '/blog/#reader-en-academy-test', '/en/recipe/#reader-en-academy-test', '/en/blog/#reader-en-academy-missing', 'https://example.org/#reader-en-academy-test') as $other)
    check(luxureat_product_guide_href($other, 'en') === $other);
foreach (array('draft', 'private', 'trash', 'future') as $status) {
    $GLOBALS['post']->post_status = $status;
    check(count(luxureat_content_search(array('lang' => 'en'))->data) === 1);
    check(luxureat_content_route_available('en/blog/test') === false);
    check(luxureat_product_guide_href($old_guide, 'en') === $old_guide);
}
$GLOBALS['post']->post_status = 'publish';
$GLOBALS['post']->post_password = 'protected';
check(count(luxureat_content_search(array('lang' => 'en'))->data) === 1);
check(luxureat_content_route_available('en/blog/test') === false);
echo "PASS current public body/search fields, route availability, language/status/password isolation, enabled pages, body-free index and no-store.\n";

$GLOBALS['cache_posts'] = array(90 => (object) array('post_type' => 'revision'), 91 => (object) array('post_type' => 'post'), 92 => (object) array('post_type' => 'attachment'));
luxureat_content_changed(90); luxureat_content_changed(91);
foreach (array('_edit_lock', '_edit_last') as $key) foreach ($GLOBALS['hooks']['updated_post_meta'] as $callback) $callback(1, 92, $key);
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

// Exercise decisions through the WordPress tag-processor API; core owns HTML parsing.
class WP_HTML_Tag_Processor {
    private $tags;
    private $index = -1;
    function __construct($body) { $this->tags = json_decode($body, true) ?: array(); }
    function next_tag($name) { while (isset($this->tags[++$this->index])) if ($this->tags[$this->index]['tag'] === $name) return true; return false; }
    function get_attribute($name) { return $this->tags[$this->index][$name] ?? null; }
}
$related = array(
    'relatedContent' => array('links' => array(array('Already linked', '/en/blog/test/'), array('Another page', '/en/recipe/test/'))),
    'relatedLinks' => array(array('href' => '/en/blog/test/')),
);
luxureat_product_filter_recommendations($related, array('proseHtml' => json_encode(array(array('tag' => 'A', 'href' => 'https://example.test/en/blog/test/')))));
check($related['relatedContent']['links'] === array(array('Another page', '/en/recipe/test/')) && !isset($related['relatedLinks']));
$gallery = (object) array('ID' => 10, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Current gallery title', 'post_content' => json_encode(array(array('tag' => 'VIDEO', 'poster' => 'https://example.test/uploads/body-poster.webp'), array('tag' => 'SOURCE', 'data-src' => 'https://example.test/uploads/current-video.mp4'))));
$GLOBALS['posts']['gallery'] = array($gallery);
$GLOBALS['meta'][10] = array('_luxureat_kind' => 'gallery', '_luxureat_lang' => 'en', '_luxureat_source_id' => 'gallery-test', '_luxureat_event_id' => 'edited-event', '_luxureat_date' => '2026-12-07', '_luxureat_gallery_data' => json_encode(array('src' => 'https://old-theme.test/stale.mp4', 'poster' => 'https://old-theme.test/stale.webp', 'width' => 1280, 'height' => 720, 'sequence' => 3)));
$GLOBALS['covers'][10] = 'https://example.test/uploads/edited-cover.webp';
$items = luxureat_gallery_data('en');
check(count($items) === 1 && $items[0]['src'] === 'https://example.test/uploads/current-video.mp4');
check($items[0]['phoneThumbnail'] === 'https://example.test/phone-thumb.webp');
check($items[0]['poster'] === 'https://example.test/uploads/body-poster.webp' && $items[0]['thumbnail'] === $GLOBALS['covers'][10]);
check($items[0]['kind'] === 'video' && $items[0]['eventId'] === 'edited-event' && $items[0]['date'] === '2026-12-07' && $items[0]['sequence'] === 3 && $items[0]['width'] === 1280);
check($items[0]['en']['title'] === 'Current gallery title' && $items[0]['zh']['title'] === '' && luxureat_gallery_data('zh') === array());
$gallery->post_content = json_encode(array(array('tag' => 'IMG', 'src' => 'https://example.test/uploads/current-photo.webp', 'alt' => 'Current per-use ALT')));
$items = luxureat_gallery_data('en');
check($items[0]['kind'] === 'photo' && $items[0]['src'] === 'https://example.test/uploads/current-photo.webp' && $items[0]['poster'] === '' && $items[0]['imageAlt'] === 'Current per-use ALT');
$gallery->post_content = '[]'; check(luxureat_gallery_data('en') === array());
$gallery->post_content = json_encode(array(array('tag' => 'IMG', 'src' => 'javascript:bad'))); check(luxureat_gallery_data('en') === array());
$gallery->post_content = json_encode(array(array('tag' => 'IMG', 'src' => 'https://example.test/uploads/current-photo.webp')));
$gallery->post_password = 'protected'; check(luxureat_gallery_data('en') === array());
$gallery->post_password = ''; $gallery->post_status = 'draft'; check(luxureat_gallery_data('en') === array());
$gallery->post_status = 'publish'; $GLOBALS['meta'][10]['_luxureat_gallery_data'] = json_encode(array('width' => '" unsafe', 'height' => 720)); check(luxureat_gallery_data('en') === array());
echo "PASS gallery media from current WordPress body; separate thumbnail/poster/original roles; current title/event/date, geometry and public-language isolation; no legacy-media fallback.\n";

$GLOBALS['meta'][10]['_luxureat_gallery_data'] = json_encode(array('width' => 1280, 'height' => 720, 'sequence' => 3, 'custom' => 'keep', 'collection' => array('zh' => array('galleryTitle' => '保留'), 'en' => array('galleryTitle' => 'Old'))));
$edited = luxureat_gallery_editor_data($gallery, array('width' => '1920', 'height' => '1080', 'sequence' => '1', 'eventId' => 'edited-event', 'date' => '', 'place' => 'Updated place', 'collection' => array('galleryTitle' => 'New')));
check($edited['width'] === 1920 && $edited['height'] === 1080 && $edited['sequence'] === 1 && $edited['date'] === '' && $edited['custom'] === 'keep');
check($edited['place']['en'] === 'Updated place' && $edited['collection']['en']['galleryTitle'] === 'New' && $edited['collection']['zh']['galleryTitle'] === '保留');
foreach (array(array('width' => '0'), array('sequence' => '-1'), array('height' => array()), array('eventId' => '../other'), array('date' => '2026-02-31')) as $bad) check(luxureat_gallery_editor_data($gallery, $bad) instanceof WP_Error);
$edited['collection']['en']['productUrl'] = '/original/';
$GLOBALS['meta'][10]['_luxureat_gallery_data'] = json_encode($edited);
$links = luxureat_gallery_editor_data($gallery, array('collection' => array('productUrl' => '', 'blogUrl' => '/test/?topic=example#anchor', 'blogLabel' => 'Test', 'flag' => 'test')));
check($links['collection']['en']['productUrl'] === '' && $links['collection']['en']['blogUrl'] === '/test/?topic=example#anchor' && $links['collection']['en']['flag'] === 'test' && !isset($links['collection']['zh']['blogUrl']));
foreach (array('javascript:bad', '//example.test', '/\\example.test', 'https://example.test/') as $bad) check(luxureat_gallery_editor_data($gallery, array('collection' => array('blogUrl' => $bad))) instanceof WP_Error);
echo "PASS gallery editor dimensions/order/date validation, per-language place/collection fields and preservation of unrelated metadata.\n";
check(!isset(luxureat_gallery_editor_data($gallery, array('sequence' => ''))['sequence']));

$news = (object) array('ID' => 20, 'menu_order' => 0, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Current news title', 'post_excerpt' => 'Current summary', 'post_content' => '[]');
$GLOBALS['posts']['news'] = array($news);
$GLOBALS['meta'][20] = array('_luxureat_source_id' => 'news-test', '_luxureat_lang' => 'en', '_luxureat_news_category' => 'Current category', '_luxureat_news_data' => json_encode(array('author' => 'Current author', 'source' => 'Publisher', 'sourceUrl' => 'https://publisher.test/', 'displayIntro' => 'Existing separate public intro', 'eventId' => 'event-one', 'sourceOrder' => 7, 'custom' => 'keep')));
$items = luxureat_news_data('en');
check($items[0]['en']['date'] === 'December 7, 2026' && $items[0]['date'] === '2026-12-07');
check(luxureat_news_date($news, 'zh') === '2026年12月7日');
check(count($items) === 1 && $items[0]['en']['title'] === 'Current news title' && $items[0]['en']['intro'] === 'Existing separate public intro' && $items[0]['en']['category'] === 'Current category');
check(!isset($items[0]['zh']) && !isset($items[0]['en']['cmsHtml']) && luxureat_news_data('zh') === array());
$response = luxureat_content_body(array('kind' => 'news', 'lang' => 'en', 'source' => 'news-test'));
check($response->data['displayDate'] === 'December 7, 2026');
check($response->data['source'] === 'news-test' && $response->data['sourceLabel'] === 'Publisher' && $response->data['intro'] === 'Existing separate public intro');
$edited = luxureat_news_editor_data($news, array('author' => '<b>Edited</b>', 'eventId' => '', 'displayIntro' => 'Ignored without checkbox'));
check($edited['author'] === 'Edited' && $edited['eventId'] === '' && !isset($edited['displayIntro']) && $edited['custom'] === 'keep' && $edited['sourceOrder'] === 7);
check(luxureat_news_editor_data($news, array('separateIntro' => '1', 'displayIntro' => ''))['displayIntro'] === '');
foreach (array(array('author' => array()), array('sourceUrl' => 'javascript:bad'), array('relatedNewsId' => '../other'), array('category' => array())) as $bad) check(luxureat_news_editor_data($news, $bad) instanceof WP_Error);
foreach (array('draft', 'private', 'trash') as $status) { $news->post_status = $status; check(luxureat_news_data('en') === array()); }
$news->post_status = 'publish'; $news->post_password = 'protected'; check(luxureat_news_data('en') === array());
echo "PASS news current fields, body-free language index, separate legacy intro, editable references and public-only isolation.\n";

function attachment_url_to_postid($url) { return $url === 'https://example.test/uploads/plain.webp' ? 32 : 0; }
function wp_get_attachment_url($id) { return 'https://example.test/uploads/' . ($id === 31 ? 'photo-100x100.webp' : 'plain.webp'); }
function wp_get_original_image_url($id) { return wp_get_attachment_url($id); }
function wp_get_attachment_metadata($id) { return array('sizes' => array('large' => array('file' => 'photo-100x100-1024x768.webp'))); }
$body = json_encode(array(array('tag' => 'IMG', 'class' => 'wp-image-31', 'src' => 'https://example.test/uploads/photo-100x100-1024x768.webp'), array('tag' => 'IMG', 'class' => 'wp-image-31', 'src' => 'https://example.test/uploads/different.webp'), array('tag' => 'IMG', 'src' => 'https://example.test/uploads/plain.webp')));
$originals = (array) luxureat_content_image_originals($body);
check($originals === array('https://example.test/uploads/photo-100x100-1024x768.webp' => 'https://example.test/uploads/photo-100x100.webp', 'https://example.test/uploads/plain.webp' => 'https://example.test/uploads/plain.webp'));
echo "PASS original image lookup uses exact attachment derivatives; rejects stale image classes and preserves original filename suffixes.\n";

$GLOBALS['meta'][20]['_luxureat_news_data'] = json_encode(array('displayDate' => 'Original displayed date'));
$news->post_password = '';
check(luxureat_news_data('en')[0]['en']['date'] === 'Original displayed date');
check(!isset(luxureat_news_editor_data($news, array('displayDate' => ''))['displayDate']));
$GLOBALS['meta'][20]['_luxureat_news_data'] = json_encode('Invalid stored type');
check(luxureat_news_data('en') === array());
check(luxureat_content_body(array('kind' => 'news', 'lang' => 'en', 'source' => 'news-test')) instanceof WP_REST_Response);

$product = (object) array('ID' => 30, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Current WP product', 'post_excerpt' => 'Edited excerpt', 'post_content' => '<p>Old summary</p><p>Current body prose</p><dl><dt>Size</dt><dd>100 g</dd></dl>');
$GLOBALS['posts']['product'] = array($product);
$GLOBALS['meta'][30] = array('_luxureat_lang' => 'en', '_luxureat_source_id' => 'en-test', '_luxureat_product_data' => json_encode(array('id' => 'test', 'order' => 0, 'title' => 'Stale title', 'desc' => 'Old summary', 'image' => 'https://example.test/old.webp', 'gallery' => array('https://example.test/old.webp', 'https://example.test/second.webp'), 'detailDescription' => 'Stale body prose', 'descriptionSections' => array(array('title' => 'Stale heading')), 'storageNotes' => 'Not a list field')));
function luxureat_catalogue_trail_html($route) { return '<nav>' . $route . '</nav>'; }
$GLOBALS['meta'][30]['_luxureat_route'] = 'en/product/fixture';
$GLOBALS['covers'][30] = 'https://example.test/new-cover.webp';
$index = luxureat_product_data('en')['products'];
check($index->{'en-test'}['title'] === 'Current WP product' && $index->{'en-test'}['desc'] === 'Edited excerpt' && $index->{'en-test'}['image'] === $GLOBALS['covers'][30]);
check(!str_contains($index->{'en-test'}['imageSrcset'], '2000w'));
check(str_contains($index->{'en-test'}['imageSrcset'], 'phone.webp 300w') && str_contains($index->{'en-test'}['imageSrcset'], $GLOBALS['covers'][30]));
foreach (array('gallery', 'detailDescription', 'descriptionSections', 'storageNotes', 'bodySlots') as $key) check(!isset($index->{'en-test'}[$key]));
check((array) luxureat_product_data('zh')['products'] === array());
$response = luxureat_content_body(array('kind' => 'product', 'lang' => 'en', 'source' => 'en-test'));
foreach (array('details', 'descriptionSections', 'detailDescription', 'videoIds', 'showcaseVideoIds') as $key) check(!isset($response->data['product'][$key]));
check($response->data['product']['title'] === 'Current WP product' && $response->data['product']['gallery'][0] === $GLOBALS['covers'][30]);
check(isset($response->data['product']['responsiveImages'][$GLOBALS['covers'][30]]['srcset']) && !isset($response->data['product']['responsiveImages']['https://example.test/old.webp']) && !isset($response->data['product']['responsiveImages'][$GLOBALS['covers'][30]]['id']));
check(str_contains($response->data['product']['bodySlots']['proseHtml'], 'Current body prose') && !str_contains($response->data['product']['bodySlots']['proseHtml'], 'Old summary'));
check($response->data['product']['trailHtml'] === '<nav>en/product/fixture</nav>');
check($response->data['product']['bodySlots']['facts'][0]['valueHtml'] === '100 g');
$product->post_content = ''; check(luxureat_content_body(array('kind' => 'product', 'lang' => 'en', 'source' => 'en-test'))->data['product']['bodySlots'] === array('proseHtml' => '', 'facts' => array()));
$product->post_status = 'draft'; check((array) luxureat_product_data('en')['products'] === array());
$product->post_status = 'publish'; $product->post_password = 'protected'; check((array) luxureat_product_data('en')['products'] === array());
echo "PASS product current title/summary/cover, body-free ordered language index, current WP prose/facts and intentional empty body; no stale metadata prose fallback.\n";

$product->post_password = '';
$GLOBALS['meta'][30]['_luxureat_route'] = 'en/product/test';
$product_search = array_values(array_filter(luxureat_content_search(array('lang' => 'en'))->data, function ($item) { return $item['type'] === 'product'; }));
check(count($product_search) === 1 && $product_search[0]['date'] === '' && $product_search[0]['sortDate'] === '');
check($product_search[0]['readerHref'] === 'https://example.test/en/product/#product-en-test');
check($product_search[0]['href'] === 'https://example.test/en/product/test/');
check($product_search[0]['summary'] === 'Edited excerpt');
$quick = array_values(array_filter(luxureat_content_search(array('lang'=>'en','view'=>'quick'))->data, fn($item)=>$item['type']==='product'))[0];
check($quick['text'] === '' && $quick['summary'] === 'Edited excerpt' && $quick['href'] === $product_search[0]['href']);
function wp_json_encode($v, $flags = 0) { return json_encode($v, $flags); }
function is_user_logged_in() { return false; }
$request = new class extends ArrayObject {
    public $etag = '';
    function get_header($key) {return $this->etag;}
    function get_route() {return '/luxureat/v1/search/en';}
};
check(luxureat_index_encoding(0,$request) === JSON_UNESCAPED_UNICODE);
$version = luxureat_index_response($quick, $request);
$request->etag = $version->headers['ETag'];
check(luxureat_index_response($quick, $request)->status === 304);
$quick['title'] = 'New';
check(luxureat_index_response($quick, $request)->status === 200);
$sample = clone $product;
$sample->post_excerpt = '';
$sample->post_content = '<nav><p>Skip the navigation text.</p></nav><h2>Section title</h2><p>这是一段<strong>完整</strong>的内容摘要。</p><p>Other details.</p>';
check(luxureat_search_summary($sample) === '这是一段完整的内容摘要。');
$sample->post_content = '<p>Further reading: Sample guide.</p><table><tr><td>12 g</td></tr></table>';
check(luxureat_search_summary($sample) === '');
echo "PASS products retain the original date-free search presentation.\n";

$product->post_content = '<p>Full original prose</p><section class="lux-product-summary-table"><h2>Authored recap</h2><table><tr><th>SKU</th><td>Current identifier</td></tr></table></section>';
$full = array_values(array_filter(luxureat_content_search(array('lang'=>'en'))->data, fn($item)=>$item['type']==='product'))[0]['text'];
$recap = array_values(array_filter(luxureat_content_search(array('lang'=>'en', 'knowledge'=>true))->data, fn($item)=>$item['type']==='product'))[0]['text'];
check(str_contains($full, 'Full original prose') && str_contains($full, 'Current identifier'));
check(!str_contains($recap, 'Full original prose') && str_contains($recap, 'Current identifier'));
$product->post_content = '<p>Edited body without recap</p>';
$recap = array_values(array_filter(luxureat_content_search(array('lang'=>'en', 'knowledge'=>true))->data, fn($item)=>$item['type']==='product'))[0]['text'];
check(str_contains($recap, 'Edited body without recap') && !str_contains($recap, 'Current identifier'));

function wp_html_split($html) { return preg_split('~(<[^>]+>)~', $html, -1, PREG_SPLIT_DELIM_CAPTURE); }
function esc_url($url) { return htmlspecialchars($url); }
function esc_html($text) { return htmlspecialchars($text); }
$GLOBALS['meta'][30]['_luxureat_product_data'] = json_encode(array('id'=>'test','order'=>0,'brand'=>'OrchardCo','category'=>'fruit','eyebrow'=>'Fruit','catalogAutoLinks'=>true));
$input = '<h2>Fruit</h2><p><a href="/manual/">Fruit</a> <code>OrchardCo</code> Fruitful ORCHARDCO fruit Fruit</p><table><tr><td><p>Fruit</p></td></tr></table>';
unset($GLOBALS['luxureat_catalog_terms']);
$auto = luxureat_catalog_links($input, 'en');
check(substr_count($auto, '#product-catalogue') === 2 && str_contains($auto, 'category=fruit&amp;brand=OrchardCo#product-catalogue">ORCHARDCO</a>'));
check(str_contains($auto, '<a href="/manual/">Fruit</a> <code>OrchardCo</code> Fruitful ') && str_contains($auto, '>fruit</a> Fruit'));
check(luxureat_catalog_links($input, 'zh') === $input);
$product->post_status = 'draft';
unset($GLOBALS['luxureat_catalog_terms']);
check(luxureat_catalog_links($input, 'en') === $input);
echo "PASS localized catalogue links skip protected text, duplicate terms and unpublished destinations.\n";
