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
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url($id, $size) { return 'https://example.test/uploads/edited-featured.webp'; }
function apply_filters($name, $value) { return $value; }
require __DIR__ . '/../scripts/templates/content-runtime.php';
require __DIR__ . '/../scripts/templates/event-runtime.php';
require __DIR__ . '/../scripts/templates/story-runtime.php';
function check($ok) { if (!$ok) throw new RuntimeException('Story runtime assertion failed'); }
$post = (object) array('ID'=>1,'post_status'=>'publish','post_password'=>'','post_title'=>'Current native title','post_excerpt'=>'Current summary','post_content'=>'<p>Opening <em>format</em></p><h2>Section 一</h2><p>Current prose</p><table><tr><td>Keep table</td></tr></table><figure><img src="https://example.test/current.webp" alt="Current use ALT"></figure><figure><img src="https://example.test/captioned.webp"><figcaption>Authored caption</figcaption></figure><blockquote>Current quote</blockquote>');
$GLOBALS['posts']=array($post);$GLOBALS['attachments'][7]=(object)array('ID'=>7,'post_type'=>'attachment','post_status'=>'inherit','post_password'=>'','post_mime_type'=>'image/webp');
$GLOBALS['meta'][1]=array('_luxureat_source_id'=>'en-story-one','_luxureat_lang'=>'en','_luxureat_story_data'=>json_encode(array('id'=>'en-story-one','order'=>0,'eyebrow'=>'Current category','meta'=>'GROUP · Brand Story','cardImage'=>'old-url','cardImageId'=>7,'cardTitle'=>'Separate card title','related'=>array(),'opening'=>array('Forbidden stale opening'),'sections'=>array(array('Forbidden stale heading','Stale prose')),'quote'=>'Forbidden stale quote')));
$r=luxureat_story_record($post);check($r['title']===$post->post_title&&$r['intro']===$post->post_excerpt&&$r['cardImage']===wp_get_attachment_url(7)&&$r['image']===get_the_post_thumbnail_url(1,'full'));check(!isset($r['opening'],$r['sections'],$r['quote'])&&count((array)luxureat_story_data('en')['articles'])===1&&(array)luxureat_story_data('zh')['articles']===array());
$a=luxureat_story_article($post);check(str_contains($a['opening'][0]['html'],'<em>format</em>')&&$a['sections'][0][0]==='Section 一'&&str_contains($a['sections'][0][1][1]['html'],'Keep table'));check($a['sectionMedia'][0][0]['alt']==='Current use ALT'&&str_contains($a['sections'][0][1][2]['html'],'Authored caption')&&$a['quote']==='Current quote');
$post->post_content='';$empty=luxureat_story_article($post);check($empty['sections']===array()&&$empty['opening']===array()&&$empty['quoteHtml']==='');
foreach(array('draft','private','trash')as$status){$post->post_status=$status;check(is_wp_error(luxureat_story_article($post))&&(array)luxureat_story_data('en')['articles']===array());}
$post->post_status='publish';$post->post_password='protected';check(is_wp_error(luxureat_story_record($post)));$post->post_password='';$GLOBALS['attachments'][7]->post_status='trash';check(is_wp_error(luxureat_story_record($post)));
echo "PASS story native title/summary/cover, independent card media, body-free language index, current prose/inline format/tables/captions/zoom ALT/quote, intentional empty body and public-only media/content.\n";
function sanitize_text_field($v) { return trim(strip_tags($v)); }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
function esc_url_raw($v, $protocols = array()) { return filter_var($v,FILTER_VALIDATE_URL) ? $v : ''; }
function luxureat_cms_post($id,$lang,$kind) { return $id === 'en-story-one' && $kind==='story' ? $GLOBALS['posts'][0] : null; }
require __DIR__ . '/../scripts/templates/story-editor.php';
$GLOBALS['attachments'][7]->post_status='inherit';
$data=json_decode($GLOBALS['meta'][1]['_luxureat_story_data'],true);$data['manual']='Keep unknown';$data['aboutPresentation']=array('labels'=>array('title'=>'About'),'divider'=>array('attachmentId'=>7,'section'=>2,'manual'=>'Keep divider'),'tour'=>array('url'=>'https://example.test/vr/','section'=>1));$GLOBALS['meta'][1]['_luxureat_story_data']=json_encode($data);
$edited=luxureat_story_editor_data($post,array('order'=>'-2','cardText'=>"First\n\nSecond",'archiveGroup'=>'New group','related'=>'en-story-one','tocLabels'=>"One\nTwo",'cardImage'=>array(array('src'=>'')),'divider'=>array(array('src'=>'7')),'about'=>array('divider'=>array('section'=>'3','alt'=>'Current divider ALT'),'tour'=>array('url'=>'https://example.test/current/','caption'=>'Current caption'))));
check(!is_wp_error($edited)&&$edited['manual']==='Keep unknown'&&$edited['order']===-2&&$edited['related']===array('en-story-one')&&$edited['tocLabels']===array('One','Two')&&!isset($edited['cardImage'],$edited['cardImageId'])&&$edited['aboutPresentation']['divider']['section']===3&&$edited['aboutPresentation']['divider']['manual']==='Keep divider');
check(luxureat_story_editor_data($post,array('tocLabels'=>"阿联酋\n全球化发展的鱼子酱产业"))['tocLabels']===array('阿联酋','全球化发展的鱼子酱产业'));
foreach(array(array('order'=>'1.2'),array('related'=>'zh-story-one'),array('cardImage'=>array(array('src'=>'missing'))),array('about'=>array('tour'=>array('url'=>'javascript:alert(1)'))),array('about'=>array('divider'=>array('section'=>'-1'))))as$bad)check(is_wp_error(luxureat_story_editor_data($post,$bad)));
echo "PASS story editor ordering/grouping, independent cards, per-use divider/VR, same-language related IDs, URL/media validation and unknown manual-field preservation.\n";
