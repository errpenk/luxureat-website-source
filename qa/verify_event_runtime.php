<?php
define('ABSPATH', __DIR__);
class WP_Error { public function __construct(public $code, public $message, public $data = null) {} }
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action(...$args) {}
function get_post_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function get_post($id) { return $GLOBALS['attachments'][$id] ?? null; }
function get_post_mime_type($post) { return (is_object($post) ? $post : get_post($post))->post_mime_type; }
function wp_get_attachment_url($id) { return 'https://example.test/uploads/current-' . $id; }
function wp_get_original_image_url($id) { return wp_get_attachment_url($id); }
function luxureat_origin_upload_images($v) { return $v; }
function luxureat_cms_posts($kind) { return $GLOBALS['posts']; }
function get_post_thumbnail_id($id) { return 7; }
function wp_get_attachment_image_url($id, $size) { return "poster-$id-$size.webp"; }
function wp_get_attachment_image_srcset($id, $size) { return "poster-$id.webp 768w"; }
function wp_get_attachment_image($id, $size, $icon, $attrs) {
    if (!empty($GLOBALS['missing_card_image'])) return '';
    if ($size !== 'medium_large' || $attrs['loading'] !== 'lazy' || !str_starts_with($attrs['sizes'], 'auto, ')) throw new RuntimeException('Card images must use native responsive media and lazy sizing.');
    return '<img loading="lazy" src="current-' . $id . '-768.webp" srcset="current-' . $id . '-300.webp 300w, current-' . $id . '-768.webp 768w" sizes="' . $attrs['sizes'] . '">';
}
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url($id, $size) { return 'https://example.test/uploads/edited-featured.webp'; }
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/event-runtime.php';
function check($ok) { if (!$ok) throw new RuntimeException('Event runtime assertion failed'); }
foreach (array(7 => 'image/webp', 8 => 'image/webp', 9 => 'text/calendar') as $id => $mime) $GLOBALS['attachments'][$id] = (object) array('ID' => $id, 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_password' => '', 'post_mime_type' => $mime);
$post = (object) array('ID' => 1, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Current WP event title', 'post_excerpt' => 'Current WP intro');
$GLOBALS['posts'] = array($post);
$data = array('id' => 'event-one', 'order' => 0, 'startDate' => '2026-10-01', 'endDate' => '2026-10-03', 'cardImage' => 'old-cover', 'previewImage' => 'old-cover', 'poster' => 'old-tall-poster', 'calendar' => 'old-calendar', 'mediaAttachmentIds' => array('cardImage' => 7, 'previewImage' => 7, 'poster' => 8, 'calendar' => 9), 'en' => array('title' => 'Old title', 'articleTitle' => 'Old title', 'intro' => 'Old intro', 'paragraphs' => array('Separate home introduction'), 'sections' => array(array('Forbidden old body', 'text')), 'quote' => 'Forbidden old quote'), 'zh' => array('title' => 'Forbidden other language'));
$GLOBALS['meta'][1] = array('_luxureat_event_data' => json_encode($data), '_luxureat_source_id' => 'event-one', '_luxureat_lang' => 'en');
$r = luxureat_event_record($post);
check($r['en']['articleTitle'] === $post->post_title && $r['en']['title'] === $post->post_title && $r['en']['intro'] === $post->post_excerpt);
check(str_contains($r['cardImageHtml'], 'current-7-768.webp') && $r['cardImageMobile'] === 'poster-7-medium_large.webp');
check($r['displayPosterSrcset'] === 'poster-8.webp 768w');
$featured_slide = $data;
$featured_slide['featuredRoles'] = array('displayPoster');
$featured_slide['displayPoster'] = 'old-slide';
$GLOBALS['meta'][1]['_luxureat_event_data'] = json_encode($featured_slide);
check(luxureat_event_record($post)['displayPosterSrcset'] === 'poster-7.webp 768w');
$GLOBALS['meta'][1]['_luxureat_event_data'] = json_encode($data);
$GLOBALS['missing_card_image'] = true; check(luxureat_event_record($post)['cardImageHtml'] === ''); $GLOBALS['missing_card_image'] = false;
check($r['en']['paragraphs'] === array('Separate home introduction'));
check($r['cardImage'] === get_the_post_thumbnail_url(1, 'full') && $r['previewImage'] === $r['cardImage'] && $r['poster'] === wp_get_attachment_url(8) && $r['calendar'] === wp_get_attachment_url(9));
check(!isset($r['zh'], $r['en']['sections'], $r['en']['quote']) && count(luxureat_event_data('en')['events']) === 1 && luxureat_event_data('zh')['events'] === array());
$data['en']['title'] = 'Separate short title'; $GLOBALS['meta'][1]['_luxureat_event_data'] = json_encode($data); check(luxureat_event_record($post)['en']['title'] === 'Separate short title');
foreach (array('draft', 'private', 'trash') as $status) { $post->post_status = $status; check(is_wp_error(luxureat_event_record($post)) && luxureat_event_data('en')['events'] === array()); }
$post->post_status = 'publish'; $post->post_password = 'protected'; check(is_wp_error(luxureat_event_record($post)));
$post->post_password = ''; $GLOBALS['attachments'][9]->post_mime_type = 'image/webp'; check(is_wp_error(luxureat_event_record($post)));
$GLOBALS['attachments'][9]->post_mime_type = 'text/calendar'; $GLOBALS['attachments'][8]->post_status = 'trash'; check(is_wp_error(luxureat_event_record($post)));
echo "PASS event current WP title/intro/featured roles, separate per-use poster/calendar/short title/home text, language/body isolation and public typed-media checks.\n";

function sanitize_text_field($v) { return trim(strip_tags($v)); }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
function esc_url_raw($v, $protocols = array()) { return filter_var($v, FILTER_VALIDATE_URL) ? $v : ''; }
require __DIR__ . '/../theme/event-editor.php';
$GLOBALS['attachments'][8]->post_status = 'inherit';
$data['custom'] = 'Keep manual root'; $data['en']['custom'] = 'Keep manual copy';
$GLOBALS['meta'][1]['_luxureat_event_data'] = json_encode($data);
$input = array('version' => 'test', 'order' => '-1', 'startDate' => '2026-10-02', 'endDate' => '2026-10-04', 'coordinates' => array('12.3', '45.6'), 'copy' => array('city' => 'New city', 'title' => 'Separate title'), 'independentTitle' => '1', 'paragraphs' => "First paragraph\n\nSecond paragraph", 'featuredRoles' => array('previewImage'), 'cardImage' => array(array('src' => '8')), 'calendar' => array(array('src' => '9')));
$edited = luxureat_event_editor_data($post, $input);
check(!is_wp_error($edited) && $edited['custom'] === 'Keep manual root' && $edited['en']['custom'] === 'Keep manual copy' && $edited['zh'] === $data['zh']);
check($edited['order'] === -1 && $edited['coordinates'] === array(12.3, 45.6) && $edited['en']['paragraphs'] === array('First paragraph', 'Second paragraph'));
check($edited['en']['independentTitle'] && $edited['en']['title'] === 'Separate title' && $edited['mediaAttachmentIds']['cardImage'] === 8 && $edited['featuredRoles'] === array('previewImage'));
$GLOBALS['meta'][1]['_luxureat_event_data'] = json_encode($edited); $current = luxureat_event_record($post);
check(str_contains($current['cardImageHtml'], 'current-8-768.webp'));
check($current['cardImage'] === wp_get_attachment_url(8) && $current['previewImage'] === get_the_post_thumbnail_url(1, 'full'));
check(luxureat_event_editor_data($post, array('mapHref' => 'https://maps.example.test/?q=Rome'))['mapHref'] === 'https://maps.example.test/?q=Rome');
check(!isset(luxureat_event_editor_data($post, array('mapHref' => ''))['mapHref']));
check(is_wp_error(luxureat_event_editor_data($post, array('mapHref' => 'javascript:alert(1)'))));
foreach (array(array('startDate' => '2026-02-31'), array('endDate' => '2026-01-01'), array('coordinates' => array('181', '45')), array('coordinates' => array('12', '-91')), array('displayWidth' => '0'), array('order' => '1.2'), array('calendar' => array(array('src' => '7'))), array('version' => 'test', 'featuredRoles' => array('calendar'))) as $bad) check(is_wp_error(luxureat_event_editor_data($post, $bad)));
echo "PASS event editor dates/coordinates/order, typed independent images/calendar, explicit featured following, per-language text/paragraphs and unknown-field preservation.\n";

$filtered = '<section><h3>Current</h3><p>Keep this prose exactly</p></section><blockquote><p>Current quote</p>' . "\n" . '</blockquote>';
$raw = '<section><h3>Current</h3><p>Keep this prose exactly</p></section><blockquote>Current quote</blockquote>';
check(luxureat_event_content($filtered, $raw) === $raw);
check(luxureat_event_content($filtered, $filtered) === $filtered);
$multiple = '<blockquote><p>One</p><p>Two</p></blockquote>';
check(luxureat_event_content($multiple, '<blockquote>One\n\nTwo</blockquote>') === $multiple);
echo "PASS event quote adapter removes only the generated single-paragraph wrapper and preserves authored/multiple paragraphs and all other body markup.\n";

function esc_url($s) { return htmlspecialchars($s, ENT_QUOTES); }
function esc_attr($s) { return htmlspecialchars($s, ENT_QUOTES); }
function esc_html($s) { return htmlspecialchars($s, ENT_QUOTES); }
function luxureat_static_url($route) { return 'https://example.test/' . $route . '/'; }
$GLOBALS['posts'] = array();
foreach (range(1,4) as $i) {
    $item = clone $post; $item->ID = 100 + $i; $GLOBALS['posts'][] = $item;
    $event = $data; $event['id'] = 'sample-' . $i; $event['startDate'] = '2026-10-0' . $i; $event['en']['cardTitle'] = 'Card & ' . $i;
    if ($i === 4) $event['featuredRoles'] = array('poster', 'cardImage');
    $GLOBALS['meta'][$item->ID] = array('_luxureat_event_data'=>json_encode($event),'_luxureat_source_id'=>$event['id'],'_luxureat_lang'=>'en');
}
$placeholder = '<section class="lux-home-exhibitions" data-recent-exhibition-strip></section>';
$initial = luxureat_home_exhibition_strip($placeholder,'en');
check(!str_contains($initial, 'data-full-poster'));
check(substr_count($initial,'class="lux-home-exhibition-card"')===4 && strpos($initial,'Card &amp; 4') < strpos($initial,'Card &amp; 1'));
check(substr_count($initial,'fetchpriority="low"')===3 && substr_count($initial,'fetchpriority="auto"')===1 && substr_count($initial,'loading="eager"')===3 && substr_count($initial,'loading="lazy"')===1 && str_contains($initial,'current-7-300.webp 300w'));
check(str_contains($initial,'sizes="(max-width: 600px) 240px, 300px"') && str_contains($initial,'/en/brand/#event-sample-4'));
check(luxureat_home_exhibition_strip($initial,'en')===$initial && luxureat_home_exhibition_strip('<p>Keep authored content</p>','en')==='<p>Keep authored content</p>');
// Saving an unused card override can turn an absent key into an empty string.
$original_meta = $GLOBALS['meta'][104]['_luxureat_event_data'];
$event = json_decode($original_meta, true);
$GLOBALS['posts'][3]->post_title = 'Current & <new>';
$GLOBALS['missing_card_image'] = true;
foreach (array('', '  ', null) as $blank) {
    $event['en']['cardTitle'] = $blank;
    $GLOBALS['meta'][104]['_luxureat_event_data'] = json_encode($event);
    $strip = luxureat_home_exhibition_strip($placeholder, 'en');
    check(str_contains($strip, '<strong>Current &amp; &lt;new&gt;</strong>'));
    check(str_contains($strip, 'alt="Current &amp; &lt;new&gt;"'));
}
$GLOBALS['posts'][3]->post_title = '';
check(str_contains(luxureat_home_exhibition_strip($placeholder, 'en'), '<strong>Separate short title</strong>'));
$GLOBALS['missing_card_image'] = false;
$GLOBALS['meta'][104]['_luxureat_event_data'] = $original_meta;
$GLOBALS['posts'][3]->post_status='draft'; $GLOBALS['posts'][2]->post_password='protected';
check(substr_count(luxureat_home_exhibition_strip($placeholder,'en'),'class="lux-home-exhibition-card"')===2);
check(str_contains(luxureat_home_exhibition_strip($placeholder,'zh'),' hidden>'));
echo "PASS first-response exhibition cards: current native titles/media, escaped copy, recent ordering, responsive early images, existing markup preservation and public/language isolation.\n";

$slot = '<section class="lux-latest-event" id="meet-us" data-latest-event></section>';
$both = $slot . "\n" . $placeholder;
$active = luxureat_home_active_events(luxureat_event_data('en')['events'], '2026-10-03');
check(count($active) === 2 && $active[0]['id'] === 'sample-1');
check(!luxureat_home_active_events($active, '2026-10-04'));
foreach (range(1,4) as $i) {
    $id = 100 + $i;
    $item = json_decode($GLOBALS['meta'][$id]['_luxureat_event_data'], true);
    $item['endDate'] = '2099-12-31';
    $item['en']['paragraphs'] = array('**First** text', '<script>Second</script>');
    $item['en']['detail'] = 'Read more';
    $GLOBALS['meta'][$id]['_luxureat_event_data'] = json_encode($item);
}
$output = luxureat_home_exhibition_strip($both, 'en');
check(strpos($output, 'data-recent-exhibition-strip') < strpos($output, 'data-latest-event'));
check(substr_count($output, 'class="lux-latest-event-slide"') === 2 && substr_count($output, '<img loading="lazy" decoding="async"') === 2);
check(str_contains($output, 'poster-8-medium_large.webp') && str_contains($output, 'poster-8.webp 768w'));
check(str_contains($output, '<strong>First</strong> text') && str_contains($output, '&lt;script&gt;Second&lt;/script&gt;'));
check(str_contains($output, 'lux-event-detail-link" href="https://example.test/en/brand/#event-sample-1"'));
check(!str_contains($output, 'sample-3') && !str_contains($output, 'sample-4'));
check(luxureat_home_exhibition_strip($output, 'en') === $output);
$GLOBALS['posts'][1]->post_status = 'draft';
$single = luxureat_home_exhibition_strip($both, 'en');
check(substr_count($single, 'class="lux-latest-event-slide"') === 1 && !str_contains($single, 'data-event-carousel-step'));
check(!str_contains(luxureat_home_exhibition_strip($both, 'zh'), 'lux-event-copy'));
echo "PASS native featured slides, date boundary, content escaping, access, positioning and mobile posters.\n";
