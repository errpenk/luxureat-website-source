<?php
define('ABSPATH',__DIR__);
$public=true;$path='legacy';$availability=['zh'=>true,'en'=>true,'en/blog/current'=>true,'blog/current'=>true,'en/private'=>false];
$catalog=[
 'zh'=>['native_id'=>1,'cms_kind'=>'page','lang'=>'zh','title'=>'Current Chinese title','description'=>'Current Chinese description','indexable'=>true,'alternate'=>'en'],
 'en'=>['native_id'=>2,'cms_kind'=>'page','lang'=>'en','title'=>'Current English title','description'=>'Current English description','indexable'=>true,'alternate'=>'zh'],
 'en/private'=>['native_id'=>3,'cms_kind'=>'page','lang'=>'en','title'=>'PRIVATE TITLE','description'=>'PRIVATE DESCRIPTION','indexable'=>true,'alternate'=>''],
 'en/blog/current'=>['native_id'=>10,'cms_kind'=>'blog','lang'=>'en','title'=>'Article','description'=>'Native excerpt','indexable'=>true,'alternate'=>'blog/current'],
 'blog/current'=>['native_id'=>11,'cms_kind'=>'blog','lang'=>'zh','title'=>'Article','description'=>'Native excerpt','indexable'=>true,'alternate'=>'en/blog/current'],
];
$meta=[10=>['_luxureat_kind'=>'blog','_luxureat_route'=>'en/blog/current'],12=>['_luxureat_kind'=>'event','_luxureat_route'=>'zh/brand#event-current']];
function add_action($hook,$callback,...$args){$GLOBALS['hooks'][$hook][]=$callback;}function add_filter(...$args){}
function add_meta_box($id,$title,$callback,...$args){$GLOBALS['boxes'][$id]=$callback;}
function luxureat_migration_preview_url($route,$id){return 'https://example.test/'.$route.'/?luxureat_migration_preview='.$id.'&preview_token=current';}
function get_option($key,$default=null){if($key==='blog_public')return$GLOBALS['public']?'1':'0';return$key==='wpseo_titles'?['website_name'=>'Native site name']:$default;}
function get_bloginfo($key){return'Native site name';}
function rest_url($path){return home_url('/wp-json/'.$path);}
function add_query_arg($key,$value,$url){return $url.'?'.$key.'='.$value;}
function home_url($path=''){return'https://example.test'.$path;}
function luxureat_static_current_path(){return$GLOBALS['path'];}
function luxureat_static_aliases(){return['legacy'=>'en/blog/current'];}
function luxureat_static_seo_catalog($with_text=true){
    if ($with_text) return $GLOBALS['catalog'];
    return array_map(function ($meta) { unset($meta['title'], $meta['description']); return $meta; }, $GLOBALS['catalog']);
}
function luxureat_route_seo_text($route){
    $GLOBALS['text_reads'][]=$route;
    return $GLOBALS['catalog'][$route];
}
function luxureat_content_route_available($route){return$GLOBALS['availability'][$route]??false;}
function luxureat_static_url($route,$suffix=''){return home_url($route==='zh'?'/':'/'.$route.'/').$suffix;}
function get_post($id){return(object)['ID'=>$id,'post_content'=>$GLOBALS['bodies'][$id]??''];}
function get_the_title($id){return$GLOBALS['titles'][$id]??'';}
function esc_url($value){return htmlspecialchars($value,ENT_QUOTES,'UTF-8');}
function esc_attr($value){return htmlspecialchars($value,ENT_QUOTES,'UTF-8');}
function esc_html($value){return htmlspecialchars($value,ENT_QUOTES,'UTF-8');}
function get_post_meta($id,$key,$single){return$GLOBALS['meta'][$id][$key]??'';}
function luxureat_seo_canonical($post,$route){return luxureat_static_url($route);}
function luxureat_seo_sitemap(){return'<urlset><url>Current native URL</url></urlset>';}
function wp_json_encode($value,$flags=0){return json_encode($value,$flags);}
function check($ok,$message){if(!$ok)throw new RuntimeException($message);}
class WP_HTML_Tag_Processor {
 private $html;
 function __construct($html){$this->html=$html;}
 function next_tag($tag){return $tag==='MAIN' && str_contains($this->html,'<main');}
 function get_attribute($name){return preg_match('~'.preg_quote($name,'~').'="([^"]*)"~',$this->html,$m)?html_entity_decode($m[1],ENT_QUOTES,'UTF-8'):null;}
}
require __DIR__.'/../theme/native-links.php';require __DIR__.'/../theme/root-metadata.php';
check(luxureat_current_route()==='en/blog/current','Aliases resolve to the current native route.');
check(luxureat_language_url('zh')===home_url('/blog/current/'),'Language switches follow the native association.');
$availability['blog/current']=false;check(luxureat_language_url('zh')===home_url('/'),'Protected translations use the language homepage.');
$post=(object)['ID'=>10,'post_type'=>'post','post_status'=>'publish','post_password'=>''];
check(luxureat_native_post_url($post)===home_url('/en/blog/current/'),'Native article permalinks use their preserved route.');
$post->post_status='draft';check(luxureat_native_post_url($post)==='','Never redirect original drafts into a public reader.');$post->post_status='publish';$post->post_password='protected';check(luxureat_native_post_url($post)==='','Password records remain protected.');$post->post_password='';$post->ID=12;check(str_ends_with(luxureat_native_post_url($post),'#event-current'),'Preserve event hash identity.');$meta[12]['_luxureat_route']='../private';check(luxureat_native_post_url($post)==='','Reject malformed native routes.');
$robots=luxureat_root_metadata('/robots.txt');check(str_contains($robots,home_url('/sitemap.xml')),'Robots advertises the native site sitemap.');
$llms=luxureat_root_metadata('/llms.txt');check(str_contains($llms,'Current English description')&&!str_contains($llms,'PRIVATE'),'Crawler text uses current public native page fields only.');
check($text_reads===['zh','en'],'Resolve only public page text, never articles or private pages');
$text_reads=[];
$availability['zh']=false;$ard=json_decode(luxureat_root_metadata('/.well-known/ard.json'),true);check($ard['specVersion']==='1.0'&&count($ard['entries'])===1&&$ard['entries'][0]['description']==='Current English description'&&$ard['entries'][0]['type']==='application/json'&&$ard['entries'][0]['url']===rest_url('luxureat/v1/search/en?view=quick')&&$ard['entries'][0]['identifier']==='urn:air:example.test:search-en','Never expose a protected home description in metadata.');
check($text_reads===['en'],'Read just the available home description');
$availability['en']=false;$ard=json_decode(luxureat_root_metadata('/.well-known/ard.json'),true);check($ard['entries']===[],'No protected metadata fallback.');
$public=false;check(str_contains(luxureat_root_metadata('robots.txt'),'Disallow: /')&&!str_contains(luxureat_root_metadata('llms.txt'),'Current'),'Respect native site search privacy.');
check(luxureat_root_metadata('unrecognized.txt')===null,'Unknown metadata paths have no source fallback.');
$catalog['zh/new-section']=['native_id'=>99,'cms_kind'=>'page'];$availability['zh/new-section']=true;$titles[99]='Current & editable';$path='zh/new-section';
$navigation=luxureat_page_navigation_link('zh/new-section');
check(str_contains($navigation,'Current &amp; editable')&&str_contains($navigation,'aria-current="page"'),'Page navigation follows the current escaped native title and active route.');
$titles[99]='English · New native title';
check(str_contains(luxureat_page_navigation_link('zh/new-section'), '>New native title</a>') && str_contains(luxureat_page_navigation_link('zh/new-section'), 'data-lux-native-page'), 'Published native footer links omit editor language labels without storing another copy of the title.');
$titles[99]='Current & editable';
$bodies[99]='<main data-lux-nav-sections="[[&quot;Current &amp; editable&quot;,&quot;alpha&quot;]]"></main>';
$navigation=luxureat_page_navigation_link('zh/new-section');
check(str_contains($navigation,'data-lux-nav-sections="[[&quot;Current &amp; editable&quot;,&quot;alpha&quot;]]"'),'Current WordPress submenu data is escaped into published navigation.');
$bodies[99]='<main></main>';check(!str_contains(luxureat_page_navigation_link('zh/new-section'),'data-lux-nav-sections'),'Removing native submenu data removes the shared navigation attribute.');
$titles[99]='';check(luxureat_page_navigation_link('zh/new-section')==='','An empty native title has no old menu-label fallback.');
$titles[99]='Hidden';$availability['zh/new-section']=false;check(luxureat_page_navigation_link('zh/new-section')==='','Unpublished or protected pages never enter public navigation.');
check(luxureat_page_navigation_link('missing')==='','Unknown navigation destinations remain absent.');
$meta[99]['_luxureat_migration_route']='zh/unrelated';foreach($hooks['add_meta_boxes_page']as$callback)$callback((object)['ID'=>99]);check(empty($boxes),'Unrelated pages receive no new preview controls.');
$meta[99]['_luxureat_migration_route']='zh/our-vision';foreach($hooks['add_meta_boxes_page']as$callback)$callback((object)['ID'=>99]);
ob_start();$boxes['luxureat-page-preview']((object)['ID'=>99]);$preview=ob_get_clean();check(str_contains($preview,'luxureat_migration_preview=99&amp;preview_token=current'),'Vision editor previews use the existing protected native preview URL.');
echo"PASS native article/hash URLs, protected translations, native crawler text, site visibility and no private metadata fallback.\n";
