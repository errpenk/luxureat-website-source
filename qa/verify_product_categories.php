<?php
define('ABSPATH',__DIR__);
function add_action(...$args) {}
function add_filter(...$args) {}
function check($ok,$msg) { if (!$ok) throw new RuntimeException($msg); }
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_posts($args) {
    if ($args['post_type'] === 'wp_block') {
        return array_values(array_filter($GLOBALS['patterns'], function ($block) use ($args) {
            return $block->post_title === $args['title'];
        }));
    }
    return $GLOBALS['posts'];
}
function get_post_stati() { return array('publish'=>'publish','private'=>'private','draft'=>'draft'); }
function get_post_meta($id,$key,$single) { return $GLOBALS['fields'][$id][$key] ?? ''; }
function metadata_exists($type,$id,$key) { return isset($GLOBALS['fields'][$id][$key]); }
function wp_strip_all_tags($html,...$unused) { return strip_tags($html); }
function get_option($key,$default=null) {
    if ($key==='luxureat_collection_film_caviar') return $GLOBALS['test_film'] ?? $default;
    if ($key==='luxureat_migration_enabled') return array('zh/product','en/product');
    if ($key==='wpseo_titles') return array('website_name'=>'Fixture');
    return $default;
}
function luxureat_migration_pages() { return array('zh/product'=>get_post(1),'en/product'=>get_post(2)); }
function luxureat_cms_post($source,$lang,$kind) { foreach ($GLOBALS['fields'] as $id=>$row) if (($row['_luxureat_source_id']??'')===$source) return get_post($id); }
function luxureat_static_url($route,$fragment='') { return 'https://example.test/'.preg_replace('~^zh/~','',$route).'/'.$fragment; }
function luxureat_current_route() { return 'caviar'; }
function esc_html($s) { return htmlspecialchars($s); }
function esc_attr($s) { return htmlspecialchars($s); }
function esc_url_raw($s,$protocols) { return $s; }
function esc_url($s) { return $s; }
function home_url() { return 'https://example.test'; }
function wp_parse_url($u,$part=-1) { return parse_url($u,$part); }
function get_the_title($id) { return get_post($id)->post_title; }
function get_the_modified_date($format,$post) { return '2026-01-0'.$post->ID; }
function esc_xml($s) { return htmlspecialchars($s); }
function get_the_post_thumbnail_url($id,$type) { return 'https://example.test/cover.jpg'; }
function luxureat_origin_upload_images($s) { return $s; }
require __DIR__.'/../theme/content-runtime.php';
require __DIR__.'/../theme/native-seo.php';
require __DIR__.'/../theme/product-categories.php';
require __DIR__.'/../theme/collection-pages.php';
$html='<main><h1>All</h1><p class="lux-page-hero-subtitle">Generic</p><strong data-caviar-count>5</strong>';
foreach (array('all','caviar','truffelixir','olive-oil','pasta') as $k) {
    $html.='<button data-caviar-filter-group="category" data-caviar-filter="'.$k.'"><span></span>Label '.$k.'</button>';
}
$html.='<nav class="lux-static-detail-links"><ul><li><h3>Stale</h3></li></ul></nav></main>';
$posts=$fields=array();
foreach (array(1=>'zh',2=>'en') as $id=>$lang) {
    $posts[$id]=(object)array('ID'=>$id,'post_status'=>'publish','post_type'=>'page','post_password'=>'','post_title'=>'Test','post_content'=>$html);
    $fields[$id]=array('_luxureat_lang'=>$lang,'_luxureat_migration_route'=>$lang.'/product','_yoast_wpseo_canonical'=>luxureat_static_url($lang.'/product'));
}
foreach (array(3=>'zh',4=>'en',5=>'zh',6=>'zh',7=>'zh',8=>'zh') as $id=>$lang) {
    $key='test-'.$id;
    $posts[$id]=(object)array('ID'=>$id,'post_status'=>$id===6?'draft':'publish','post_type'=>'post','post_password'=>$id===7?'hidden':'','post_title'=>'Fixture '.$id,'post_content'=>'','post_excerpt'=>'Sample description.');
    $fields[$id]=array('_luxureat_lang'=>$lang,'_luxureat_kind'=>'product','_luxureat_route'=>($lang==='zh'?'':'en/').'product/'.$key,
        '_luxureat_source_id'=>$lang.'-'.$key,'_luxureat_product_data'=>json_encode(array('id'=>$key,'order'=>$id,'category'=>$id===5?'olive-oil':'caviar',
        'categories'=>$id===5?array('truffelixir','olive-oil'):array('caviar'))));
}
$fields[8]['_yoast_wpseo_meta-robots-noindex']='1';
$pattern = (object) array('post_type'=>'wp_block', 'post_status'=>'publish', 'post_password'=>'',
    'post_title'=>'LuxurEat Caviar Intro ZH', 'post_content'=>'<!-- wp:paragraph --><p>Items: {count} &amp; <strong>details</strong>.</p><!-- /wp:paragraph -->');
$english = clone $pattern;
$english->post_title = 'LuxurEat Caviar Intro EN';
$english->post_content = '<p>Selection of <b>{count}</b> &amp; details.</p>';
$patterns = array($pattern, $english);
$c=luxureat_static_seo_catalog(false);
check($c['caviar']['alternate']==='en/caviar' && $c['en/caviar']['alternate']==='caviar','Paired translations');
check(array_keys($c['caviar']['members'])===array('product/test-3'),'Private, draft and noindex products are excluded');
check(isset($c['olive-oil'],$c['flavoured-syrups']) && !isset($c['pasta'],$c['en/olive-oil']),'Multi-category member without empty routes');
check(luxureat_seo_canonical($posts[1],'caviar')==='https://example.test/caviar/','Independent canonical');
$html=luxureat_category_content(luxureat_collection_detail_links($posts[1],$html),'zh','caviar');
check(strpos($html,'href="https://example.test/flavoured-syrups/#product-catalogue"')!==false,'Crawlable category navigation');
check(strpos($html,'<h1>Label caviar</h1>')!==false && strpos($html,'<span class="block lux-category-intro">Items: 1 &amp; details.</span>')!==false,'Plain, escaped collection introduction');
check(luxureat_route_seo_text('caviar')['description']==='Items: 1 & details.', 'SEO and search use plain text');
$en_html = luxureat_category_content($posts[2]->post_content, 'en', 'en/caviar');
check(strpos($en_html, '<span class="block lux-category-intro">Selection of 1 &amp; details.</span>')!==false, 'English intro uses the same plain text styling');
check(luxureat_route_seo_text('en/caviar')['description']==='Selection of 1 & details.', 'English previews use the matching introduction');
check(luxureat_route_seo_text('olive-oil')['description']==='Sample description.', 'Other collections retain their original summaries');
$pattern->post_content = '<p>Edited {count}</p>';
luxureat_category_intro_changed(20, $pattern);
luxureat_static_seo_catalog(false);
check(luxureat_route_seo_text('caviar')['description']==='Edited 1', 'A pattern edit invalidates cached text');
$posts[6]->post_status='publish';
$GLOBALS['luxureat_seo_catalog']=null;
luxureat_static_seo_catalog(false);
check(luxureat_route_seo_text('caviar')['description']==='Edited 2', 'Count follows newly published products');
check(luxureat_route_seo_text('en/caviar')['description']==='Selection of 1 & details.', 'Counts and edits stay local to each language');
$posts[6]->post_status='draft';
$GLOBALS['luxureat_seo_catalog']=null;
foreach (array('post_status'=>'draft', 'post_password'=>'hidden', 'post_content'=>'', 'post_title'=>'Renamed') as $field=>$value) {
    $previous=$pattern->$field;
    $pattern->$field=$value;
    check(luxureat_category_text($c['caviar'])['description']==='', 'Withhold unavailable introduction: '.$field);
    $pattern->$field=$previous;
}
foreach (array(array(), array($pattern, clone $pattern)) as $patterns) {
    check(luxureat_category_text($c['caviar'])['description']==='', 'No stale copy on deletion or duplicate identity');
}
$patterns = array($pattern);
check(luxureat_category_text($c['en/caviar'])['description']==='', 'A missing English pattern cannot fall back to Chinese');
$patterns[] = $english;
check(strpos($html,'test-3/')!==false && strpos($html,'test-5/')===false && strpos($html,'Stale')===false,'Filtered server links');
check(substr_count($html,'class="lux-catalogue-trail"')===1 && strpos($html,'<span aria-current="page">Label caviar</span>')!==false,'Visible collection trail');
check(count(luxureat_catalogue_trail('en/caviar'))===3 && !luxureat_catalogue_trail('zh/product'),'Only collection and detail pages get the trail');
$trail=luxureat_catalogue_trail('en/product/test-4');
check(array_column($trail,'position')===array(1,2,3,4) && array_column($trail,'name')===array('Home','Products','Label caviar','Fixture 4'),'Localized product hierarchy');
check(array_column($trail,'item')===array_map('luxureat_static_url',array('en','en/product','en/caviar','en/product/test-4')),'Same-language public links');
$posts[5]->post_title='Fixture &amp; "Test"';
$nav=luxureat_catalogue_trail_html('product/test-5');
check(strpos($nav,'href="https://example.test/olive-oil/"')!==false && strpos($nav,'flavoured-syrups')===false && substr_count($nav,'<a ')===3,'Use primary membership even if secondary is listed first');
check(strpos($nav,'Fixture &amp; &quot;Test&quot;')!==false && strpos($nav,'aria-current="page"')!==false,'Escaped non-link current label');
$fields[5]['_luxureat_product_data']=json_encode(array('id'=>'test-5','category'=>'caviar'));
check(count(luxureat_catalogue_trail('product/test-5'))===3,'Do not link to an unrelated collection');
$posts[1]->post_password='protected';
check(count(luxureat_catalogue_trail('product/test-3'))===2,'Omit unavailable parent routes');
$posts[1]->post_password='';
$map=luxureat_seo_sitemap();
check(strpos($map,'<loc>https://example.test/caviar/</loc>')!==false && strpos($map,'hreflang="en" href="https://example.test/en/caviar/"')!==false,'Sitemap translations');
$posts[3]->post_status='private';
$GLOBALS['luxureat_seo_catalog']=null;
$c=luxureat_static_seo_catalog(false);
check(!isset($c['caviar']) && $c['en/caviar']['alternate']==='','Removing the last product drops the route and reciprocal hreflang');
echo "PASS localized catalogue collections and crawler discovery.\n";

function get_post_mime_type($post) { return $post->post_mime_type; }
function wp_get_original_image_url($id) { return false; }
function wp_get_attachment_url($id) { return 'https://example.test/' . $id; }
function is_wp_error($item) { return $item instanceof WP_Error; }
class WP_Error {}
$fragment = '<section class="lux-dark-photo-block"><div class="lux-dark-photo-bg" style="background-image:none"></div><h1>Test</h1><p>Summary</p></section>';
check(luxureat_collection_film_hero($fragment,'caviar','zh','Test') === $fragment, 'No film by default');
foreach ([9991=>'video/mp4',9992=>'image/jpeg'] as $id=>$mime) {
    $posts[$id] = (object) ['ID'=>$id,'post_type'=>'attachment','post_status'=>'inherit','post_password'=>'','post_mime_type'=>$mime];
}
$test_film = ['video'=>9991,'poster'=>9992,'items'=>['alpha']];
check(!luxureat_collection_film('caviar','beta') && !luxureat_collection_film('pasta','alpha'), 'Only selected products receive film');
check(luxureat_collection_film('caviar','alpha')['src'] === 'https://example.test/9991', 'Selected product uses native attachment');
foreach (['zh','en'] as $locale) {
    $with_film = luxureat_collection_film_hero($fragment,'caviar',$locale,'Test');
    check(substr_count($with_film, '<video ')===1 && strpos($with_film, '<h1>Test</h1><p>Summary</p>')!==false, 'Only add one film; keep heading and summary');
}
$test_film['show_hero'] = false;
foreach (['zh','en'] as $locale) {
    check(luxureat_collection_film_hero($fragment,'caviar',$locale,'Test') === $fragment, 'Disabled category film preserves the original hero');
}
check(luxureat_collection_film('caviar','alpha')['src'] === 'https://example.test/9991' && !luxureat_collection_film('caviar','beta'), 'Product selection is independent of the category film');
$test_film['show_hero'] = true;
check(luxureat_collection_film('caviar') !== null, 'Category film can be restored');
$posts[9991]->post_status='trash';
check(luxureat_collection_film_hero($fragment,'caviar','zh','Test') === $fragment, 'Unavailable video restores original layout');
