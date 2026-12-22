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
function esc_html($text) { return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url($id, $size) { return empty($GLOBALS['empty_cover']) ? 'https://example.test/uploads/edited-featured.webp' : ''; }
function get_post_thumbnail_id($id) { return empty($GLOBALS['empty_cover']) ? 8 : 0; }
function wp_get_attachment_image($id, $size, $icon, $attrs) {
    $GLOBALS['image_calls'][] = array($id, $size, $attrs);
    if (!$id) return '';
    return '<img src="current-' . $id . '.webp" srcset="small-' . $id . '.webp 320w, current-' . $id . '.webp 1080w" sizes="' . $attrs['sizes'] . '" width="1080" height="720" loading="lazy" decoding="async">';
}
function apply_filters($name, $value) { return $value; }
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/event-runtime.php';
require __DIR__ . '/../theme/story-runtime.php';
function check($ok) { if (!$ok) throw new RuntimeException('Story runtime assertion failed'); }
$post = (object) array('ID'=>1,'post_status'=>'publish','post_password'=>'','post_title'=>'Current native title','post_excerpt'=>'Current summary','post_content'=>'<p>Opening <em>format</em></p><h2>Section 一</h2><p>Current prose</p><table><tr><td>Keep table</td></tr></table><figure><img src="https://example.test/current.webp" srcset="https://example.test/small.webp 320w, https://example.test/current.webp 1080w" sizes="auto, 50vw" width="1080" height="720" loading="lazy" alt="Current use ALT"></figure><figure><img src="https://example.test/captioned.webp"><figcaption>Authored caption</figcaption></figure><blockquote>Current quote</blockquote>');
$GLOBALS['posts']=array($post);$GLOBALS['attachments'][7]=(object)array('ID'=>7,'post_type'=>'attachment','post_status'=>'inherit','post_password'=>'','post_mime_type'=>'image/webp');
$GLOBALS['meta'][1]=array('_luxureat_source_id'=>'en-story-one','_luxureat_lang'=>'en','_luxureat_story_data'=>json_encode(array('id'=>'en-story-one','order'=>0,'eyebrow'=>'Current category','meta'=>'GROUP · Brand Story','cardImage'=>'old-url','cardImageId'=>7,'cardTitle'=>'Separate card title','related'=>array(),'opening'=>array('Forbidden stale opening'),'sections'=>array(array('Forbidden stale heading','Stale prose')),'quote'=>'Forbidden stale quote')));
$r=luxureat_story_record($post);check($r['title']===$post->post_title&&$r['intro']===$post->post_excerpt&&$r['cardImage']===wp_get_attachment_url(7)&&$r['image']===get_the_post_thumbnail_url(1,'full'));check(!isset($r['opening'],$r['sections'],$r['quote'])&&count((array)luxureat_story_data('en')['articles'])===1&&(array)luxureat_story_data('zh')['articles']===array());
$a=luxureat_story_article($post);check(str_contains($a['opening'][0]['html'],'<em>format</em>')&&$a['sections'][0][0]==='Section 一'&&str_contains($a['sections'][0][1][1]['html'],'Keep table'));check($a['sectionMedia'][0][0]['alt']==='Current use ALT'&&str_contains($a['sections'][0][1][2]['html'],'Authored caption')&&$a['quote']==='Current quote');
check(str_contains($r['imageHtml'], 'small-8.webp 320w') && str_contains($r['imageHtml'], 'sizes="auto, ') && str_contains($r['imageHtml'], 'width="1080"'));
check(str_contains($a['sectionMedia'][0][0]['imageHtml'], 'small.webp 320w') && str_contains($a['sectionMedia'][0][0]['imageHtml'], 'sizes="auto, 50vw"') && str_contains($a['sectionMedia'][0][0]['imageHtml'], 'alt="Current use ALT"'));
$cover_data=json_decode($GLOBALS['meta'][1]['_luxureat_story_data'],true);$cover_data['coverPosition']='50% 25%';$GLOBALS['meta'][1]['_luxureat_story_data']=json_encode($cover_data);luxureat_story_record($post);
check(end($GLOBALS['image_calls'])[2]['style']==='object-position: 50% 25%');
$GLOBALS['empty_cover']=true;$no_cover=luxureat_story_record($post);check($no_cover['image']==='' && $no_cover['imageHtml']==='');$GLOBALS['empty_cover']=false;
echo "PASS native responsive cover candidates/dimensions, authored body image sizing and ALT, cover positioning and removed-cover isolation.\n";
$post->post_content='';$empty=luxureat_story_article($post);check($empty['sections']===array()&&$empty['opening']===array()&&$empty['quoteHtml']==='');
foreach(array('draft','private','trash')as$status){$post->post_status=$status;check(is_wp_error(luxureat_story_article($post))&&(array)luxureat_story_data('en')['articles']===array());}
$post->post_status='publish';$post->post_password='protected';check(is_wp_error(luxureat_story_record($post)));$post->post_password='';$GLOBALS['attachments'][7]->post_status='trash';check(is_wp_error(luxureat_story_record($post)));
echo "PASS story native title/summary/cover, independent card media, body-free language index, current prose/inline format/tables/captions/zoom ALT/quote, intentional empty body and public-only media/content.\n";
function sanitize_text_field($v) { return trim(strip_tags($v)); }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
function esc_url_raw($v, $protocols = array()) { return filter_var($v,FILTER_VALIDATE_URL) ? $v : ''; }
function luxureat_cms_post($id,$lang,$kind) { return $id === $GLOBALS['meta'][1]['_luxureat_source_id'] && $lang==='en' && $kind==='story' ? $GLOBALS['posts'][0] : null; }
require __DIR__ . '/../theme/story-editor.php';
$GLOBALS['attachments'][7]->post_status='inherit';
$data=json_decode($GLOBALS['meta'][1]['_luxureat_story_data'],true);$data['manual']='Keep unknown';$data['aboutPresentation']=array('labels'=>array('title'=>'About'),'divider'=>array('attachmentId'=>7,'section'=>2,'manual'=>'Keep divider'),'tour'=>array('url'=>'https://example.test/vr/','section'=>1));$GLOBALS['meta'][1]['_luxureat_story_data']=json_encode($data);
$edited=luxureat_story_editor_data($post,array('order'=>'-2','cardText'=>"First\n\nSecond",'archiveGroup'=>'New group','related'=>'en-story-one','tocLabels'=>"One\nTwo",'cardImage'=>array(array('src'=>'')),'divider'=>array(array('src'=>'7')),'about'=>array('divider'=>array('section'=>'3','alt'=>'Current divider ALT'),'tour'=>array('url'=>'https://example.test/current/','caption'=>'Current caption'))));
check(!is_wp_error($edited)&&$edited['manual']==='Keep unknown'&&$edited['order']===-2&&$edited['related']===array('en-story-one')&&$edited['tocLabels']===array('One','Two')&&!isset($edited['cardImage'],$edited['cardImageId'])&&$edited['aboutPresentation']['divider']['section']===3&&$edited['aboutPresentation']['divider']['manual']==='Keep divider');
check(luxureat_story_editor_data($post,array('tocLabels'=>"阿联酋\n全球化发展的鱼子酱产业"))['tocLabels']===array('阿联酋','全球化发展的鱼子酱产业'));
foreach(array(array('order'=>'1.2'),array('related'=>'zh-story-one'),array('cardImage'=>array(array('src'=>'missing'))),array('about'=>array('tour'=>array('url'=>'javascript:alert(1)'))),array('about'=>array('divider'=>array('section'=>'-1'))))as$bad)check(is_wp_error(luxureat_story_editor_data($post,$bad)));
echo "PASS story editor ordering/grouping, independent cards, per-use divider/VR, same-language related IDs, URL/media validation and unknown manual-field preservation.\n";

// DOM-backed adapter for the WordPress tag API used by the initial card render.
class WP_HTML_Tag_Processor {
    private $document; private $nodes; private $index = -1;
    function __construct($html) {
        $this->document = new DOMDocument(); $before = libxml_use_internal_errors(true);
        $this->document->loadHTML('<?xml encoding="UTF-8">' . $html, LIBXML_NONET);
        libxml_clear_errors(); libxml_use_internal_errors($before);
        $this->nodes = iterator_to_array($this->document->getElementsByTagName('*'));
    }
    function next_tag($name = null) {
        while (isset($this->nodes[++$this->index])) if ($name === null || strcasecmp($this->nodes[$this->index]->tagName, $name) === 0) return true;
        return false;
    }
    function get_attribute($name) { $node=$this->nodes[$this->index]; return $node->hasAttribute($name) ? $node->getAttribute($name) : null; }
    function set_attribute($name,$value) { $this->nodes[$this->index]->setAttribute($name,$value === true ? '' : $value); }
    function remove_attribute($name) { $this->nodes[$this->index]->removeAttribute($name); }
    function get_updated_html() { $html=''; foreach($this->document->getElementsByTagName('body')->item(0)->childNodes as $node) $html.=$this->document->saveHTML($node); return $html; }
}
$card='<article class="other lux-journal-season-card"><div><img class="cover" src="old.webp" srcset="old-small.webp 420w" data-lux-src="old.webp" data-lux-mobile-src="old-small.webp" width="420" height="300"><button data-reader-open="en-story-one">Read</button></div><h4>Keep authored layout</h4></article>';
$other='<article><img src="unrelated.webp"></article>';
$current=luxureat_story_card_images($other.$card,'en');
check(str_starts_with($current,$other)&&str_contains($current,get_the_post_thumbnail_url(1,'full'))&&!str_contains($current,wp_get_attachment_url(7))&&!str_contains($current,'old.webp')&&!str_contains($current,'srcset=')&&!str_contains($current,'data-lux-')&&str_contains($current,'class="cover"')&&str_contains($current,'Current native title')&&str_contains($current,'object-position: center')&&!str_contains($current,'Separate card title'));
check(luxureat_story_card_images($current,'en')===$current&&luxureat_story_card_images($card,'zh')==='');
$position_data=json_decode($GLOBALS['meta'][1]['_luxureat_story_data'],true);$position_data['cardPosition']='center 62%';$GLOBALS['meta'][1]['_luxureat_story_data']=json_encode($position_data);
check(str_contains(luxureat_story_card_images($card,'en'),'object-position: center 62%'));
$post->post_title='Current <title> & cover';$escaped=luxureat_story_card_images($card,'en');check(str_contains($escaped,'Current &lt;title&gt; &amp; cover')&&!str_contains($escaped,'<h4>Current <title>'));$post->post_title='Current native title';
$post->post_status='draft';check(luxureat_story_card_images($other.$card,'en')===$other);$post->post_status='publish';
$GLOBALS['attachments'][7]->post_status='trash';check(luxureat_story_card_images($card,'en')==='');
check(luxureat_story_card_images('','en')===''&&luxureat_story_card_images($other,'en')===$other);
echo "PASS seasonal initial native cover, article title/cover instead of independent card overrides, stale candidate removal, unrelated markup preservation, idempotency and unpublished/language/media isolation.\n";

function esc_attr($value) { return esc_html($value); }
function esc_url($value) { return esc_html(esc_url_raw($value)); }
$GLOBALS['attachments'][7]->post_status='inherit';
$GLOBALS['meta'][1]['_luxureat_source_id']=$data['id']='en-about';
$data['aboutPresentation']['tour']['section']=0;
$data['aboutPresentation']['divider']['section']=0;
$GLOBALS['meta'][1]['_luxureat_story_data']=json_encode($data);
$post->post_title='Current｜Title & more';
$post->post_content='<p>Lead <em>copy</em></p><h2>Section</h2><figure><img src="https://example.test/zoom.webp" alt="Photo"></figure><blockquote>Quote</blockquote>';
$slot='<section id="test" data-about-story></section>';
$rendered=luxureat_about_story_section($slot,'en');
foreach (array('data-about-rendered','Current｜</span>Title &amp; more','Lead <em>copy</em>', 'data-about-image="https://example.test/zoom.webp"', 'data-about-carousel-step="1"', 'lux-about-section-divider','<iframe loading="lazy"', 'Quote') as $expected) check(str_contains($rendered,$expected));
check(luxureat_about_story_section($rendered,'en')===$rendered&&luxureat_about_story_section($slot,'zh')===$slot);
$post->post_password='protected';check(luxureat_about_story_section($slot,'en')===$slot);
$post->post_password='';$post->post_status='draft';check(luxureat_about_story_section($slot,'en')===$slot);
echo "PASS initial About markup, native labels, responsive media, zoom and carousel controls, protected and missing translations.\n";
