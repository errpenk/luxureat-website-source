<?php
define('ABSPATH', __DIR__);
$actions = array();
function add_action($name, $callback, ...$args) { $GLOBALS['actions'][$name][] = $callback; }
function add_filter(...$args) {}
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
$posts = array(); $metadata = array();
foreach (array(1=>'en/blog/current',2=>'blog/current',3=>'en/product/current',4=>'en/page',5=>'en/unsafe',6=>'en/duplicate',7=>'en/duplicate') as $id=>$route) {
    $posts[$id] = (object) array('ID'=>$id,'post_type'=>$id===4?'page':'post','post_status'=>'publish','post_password'=>'','post_title'=>'Current native title','post_excerpt'=>'Current native excerpt');
    $metadata[$id] = array('_luxureat_kind'=>$id===3?'product':'blog','_luxureat_lang'=>$id===2?'zh':'en','_luxureat_source_id'=>'source-'.$id,
        ($id===4?'_luxureat_migration_route':'_luxureat_route')=>$route);
}
$metadata[1] += array('_yoast_wpseo_title'=>'<b>Curated title</b>', '_yoast_wpseo_metadesc'=>'', '_luxureat_translation_id'=>2);
$metadata[2]['_luxureat_translation_id'] = 1;
$metadata[3]['_luxureat_product_data'] = json_encode(array('sku'=>'CURRENT-123', 'brand'=>'Current brand', 'eyebrow'=>'Current category'));
$metadata[4]['_yoast_wpseo_opengraph-image-id'] = 10;
$metadata[5]['_luxureat_route'] = 'en/unsafe?preview=1';
function get_posts($args) { return array_values($GLOBALS['posts']); }
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_post_stati() { return array('publish'=>'publish','draft'=>'draft','private'=>'private'); }
function get_post_meta($id,$key,$single) { return $GLOBALS['metadata'][$id][$key] ?? ''; }
function metadata_exists($type,$id,$key) { return array_key_exists($key,$GLOBALS['metadata'][$id] ?? array()); }
function wp_strip_all_tags($text) { return strip_tags($text); }
function wpseo_replace_vars($text,$post) { return str_replace(array('%%title%%','%%term_title%%'),array($post->post_title ?? '',$post->name ?? ''),$text); }
function wp_get_post_terms(...$args) { return array('Native tag'); }
function is_wp_error($value) { return false; }
function luxureat_content_route_available($route) { foreach ($GLOBALS['posts'] as $p) if (($GLOBALS['metadata'][$p->ID]['_luxureat_route']??$GLOBALS['metadata'][$p->ID]['_luxureat_migration_route']??'')===$route) return $p->post_status==='publish'&&$p->post_password===''; return false; }
function luxureat_static_current_path() { return $GLOBALS['route']; }
function luxureat_static_aliases() { return array('legacy'=>'en/blog/current'); }
function esc_url_raw($url,$protocols) { return preg_match('~^https?://~',$url) ? $url : ''; }
function luxureat_origin_upload_images($url) { return $url; }
function wp_get_attachment_image_url($id,$size) { return 'https://example.test/uploads/'.$id.'.webp'; }
function get_the_post_thumbnail_url($id,$size) { return 'https://example.test/uploads/featured-'.$id.'.webp'; }
function luxureat_static_url($route) { return 'https://example.test/'.$route.'/'; }
function home_url() { return 'https://example.test'; }
function wp_parse_url($url,$part) { return parse_url($url,$part); }
function get_the_modified_date($format,$post) { return '2026-12-07T10:00:00+00:00'; }
function esc_xml($value) { return htmlspecialchars($value,ENT_QUOTES|ENT_XML1,'UTF-8'); }
function current_user_can($cap) { return !in_array($cap, $GLOBALS['denied_caps'] ?? array(), true); }
function wp_die($message,...$args) { throw new RuntimeException($message); }
function check_admin_referer($action) { throw new RuntimeException('Invalid nonce'); }
class baiduseo_common {}
class WPSEO_Taxonomy_Meta {
    static function get_term_meta($term,$taxonomy) { return $GLOBALS['yoast_term_meta'][$term->term_id] ?? array(); }
}
function get_option($key, $default=false) { return $GLOBALS['geo_options'][$key] ?? $default; }
function get_queried_object() { return $GLOBALS['geo_queried_object'] ?? null; }
require __DIR__.'/../theme/native-seo.php';
$c = luxureat_static_seo_catalog();
check(count($c)===4&&!isset($c['en/duplicate'],$c['en/unsafe?preview=1']), 'Reject ambiguous and malformed routes.');
check($c['en/blog/current']['title']==='Curated title'&&$c['en/blog/current']['description']==='', 'Explicit empty native SEO never revives source copy.');
check($c['blog/current']['title']==='Current native title', 'Missing native field derives from the current native title.');
check($c['en/product/current']['sku']==='CURRENT-123'&&$c['en/product/current']['brand']==='Current brand', 'Product schema uses current native fields.');
check($c['en/blog/current']['alternate']==='blog/current', 'Translation uses native relationship.');
$GLOBALS['route']='legacy';check(luxureat_static_seo_value('description','HISTORICAL COPY')==='', 'No literal fallback for an intentional empty description.');
$posts[1]->post_password='protected';check(luxureat_cms_seo_overrides('en/blog/current')===array(), 'Protected records supply no public SEO.');$posts[1]->post_password='';
check(luxureat_seo_image($posts[4])==='https://example.test/uploads/10.webp', 'Native page share image reads its selected attachment.');
$metadata[4]['_yoast_wpseo_opengraph-image-id']=0;check(luxureat_seo_image($posts[4])==='', 'Cleared image ID stays empty.');
$metadata[4]['_yoast_wpseo_opengraph-image']='';check(luxureat_seo_image($posts[4])==='', 'Explicit empty image URL stays empty.');
$metadata[1]['_yoast_wpseo_canonical']='javascript:alert(1)';check(luxureat_seo_canonical($posts[1],'en/blog/current')==='https://example.test/en/blog/current/', 'Reject invalid canonical protocol.');
$metadata[1]['_yoast_wpseo_canonical']='https://example.test/custom/';check(luxureat_seo_canonical($posts[1],'en/blog/current')==='https://example.test/custom/', 'Honor current canonical.');
$posts[2]->post_status='draft';$sitemap=luxureat_seo_sitemap();check(strpos($sitemap,'https://example.test/blog/current/')===false&&strpos($sitemap,'https://example.test/custom/')!==false,'Sitemap excludes protected peers and uses current canonical.');
$metadata[1]['_yoast_wpseo_canonical']='https://outside.test/current/';check(strpos(luxureat_seo_sitemap(),'<loc>https://outside.test/')===false,'Do not list an external canonical as an owned URL.');
$metadata[3]['_yoast_wpseo_meta-robots-noindex']='1';$luxureat_seo_catalog=null;check(strpos(luxureat_seo_sitemap(),'<loc>https://example.test/en/product/current/')===false,'Noindex records leave the sitemap.');
$metadata[1]['_luxureat_translation_id']=3;$luxureat_seo_catalog=null;check(luxureat_static_seo_catalog()['en/blog/current']['alternate']==='','Do not link a same-language or different-kind translation.');
echo "Native SEO fields, empty values, product schema, translations, canonical and public sitemap passed.\n";

$geo_options = array();
check(luxureat_seo_geo_schema($posts[4], 'en/page') === null, 'Unconfigured content retains native schema.');
$geo = array('@context'=>'https://schema.org','@graph'=>array(array('@type'=>'Organization','name'=>'Fixture company')));
$metadata[4]['baiduseo_geo_page'] = array('enabled'=>true,'activeSchemaMode'=>'custom','form'=>array('customSchemaJson'=>json_encode($geo)));
check(luxureat_seo_geo_schema($posts[4], 'en/page') === $geo, 'Page GEO reads current WordPress configuration.');
$metadata[1]['baiduseo_geo_post'] = $metadata[4]['baiduseo_geo_page'];
check(luxureat_seo_geo_schema($posts[1], 'en/blog/current') === $geo, 'Post GEO reads the per-article override.');
$geo_options['baiduseo_geo_home'] = $metadata[4]['baiduseo_geo_page'];
check(luxureat_seo_geo_schema($posts[4], 'zh') === $geo, 'Root homepage uses the homepage configuration.');
$metadata[4]['baiduseo_geo_page']['form']['customSchemaJson'] = '{broken';
check(luxureat_seo_geo_schema($posts[4], 'en/page') === null, 'Invalid JSON retains the native schema.');
$metadata[4]['baiduseo_geo_page']['enabled'] = false;
check(luxureat_seo_geo_schema($posts[4], 'en/page') === array(), 'Explicitly disabled page GEO suppresses its schema.');
$geo_options['baiduseo_geo_common']['switchState']['schema'] = 0;
check(luxureat_seo_geo_schema($posts[1], 'en/blog/current') === array(), 'Global schema switch takes precedence.');
$posts[1]->post_password = 'protected';
check(luxureat_seo_geo_schema($posts[1], 'en/blog/current') === null, 'Protected content never exposes saved GEO.');
echo "GEO homepage, page and post configuration, invalid input and switches passed.\n";

$geo_options['baiduseo_geo_common']['switchState']['schema'] = 1;
$geo_options['baiduseo_geo_cate_9'] = array('enabled'=>true,'activeSchemaMode'=>'custom','form'=>array('customSchemaJson'=>json_encode($geo)));
$geo_queried_object = (object) array('taxonomy'=>'category','term_id'=>9);
check(luxureat_seo_geo_yoast_graph(array()) === $geo['@graph'], 'Category archives use their saved collection graph.');
$geo_queried_object = $posts[1];$posts[1]->post_password = '';
check(luxureat_seo_geo_yoast_graph(array()) === $geo['@graph'], 'Native Yoast routes share the same configured graph without duplicate output.');
$geo_queried_object->post_status = 'private';
check(luxureat_seo_geo_yoast_graph(array('native')) === array('native'), 'Private content retains its existing access-aware SEO path.');
echo "GEO native routes and category archives passed.\n";

$geo_queried_object = (object) array('taxonomy'=>'category','term_id'=>9);
$geo_options['baiduseo_geo_cate_9']['form']['seoTitle'] = '<b>Current collection</b>';
$geo_options['baiduseo_geo_cate_9']['form']['seoDesc'] = 'Current category description';
check(luxureat_seo_geo_category_field('native', 'seoTitle') === 'Current collection', 'Category titles read the saved configuration without renaming the term.');
check(luxureat_seo_geo_category_field('native', 'seoDesc') === 'Current category description', 'Category descriptions read current SEO settings.');
$geo_queried_object->name = 'Fixture category';
$yoast_term_meta[9] = array('wpseo_title'=>'<b>%%term_title%%</b> &amp; SEO', 'wpseo_desc'=>'Yoast description');
check(luxureat_seo_geo_category_field('native', 'seoTitle') === 'Fixture category & SEO', 'Explicit Yoast category titles take priority and resolve variables.');
check(luxureat_seo_geo_category_field('native', 'seoDesc') === 'Yoast description', 'Explicit Yoast descriptions take priority over GEO.');
$yoast_term_meta[9]['wpseo_opengraph-title'] = 'Yoast social title';
check(luxureat_seo_geo_category_field('native', 'seoTitle', 'opengraph-title') === 'Yoast social title', 'Network-specific Yoast fields take priority on their network.');
check(luxureat_seo_geo_category_field('native', 'seoTitle', 'twitter-title') === 'Fixture category & SEO', 'Missing social overrides retain the primary Yoast field.');
$yoast_term_meta[9] = array();
check(luxureat_seo_geo_category_field('native', 'seoDesc') === 'Current category description', 'Unconfigured Yoast fields retain the saved GEO fallback.');
$geo_queried_object = $posts[4];
check(luxureat_seo_geo_category_field('native', 'seoTitle') === 'native', 'Category filters never replace singular Yoast fields.');
echo "GEO category title and description ownership passed.\n";

function is_admin() { return $GLOBALS['geo_is_admin'] ?? false; }
$query = new class {
    public $main = true, $category = true, $settings = array();
    function is_main_query() { return $this->main; }
    function is_category() { return $this->category; }
    function set($key, $value) { $this->settings[$key] = $value; }
};
foreach ($actions['pre_get_posts'] as $callback) $callback($query);
check($query->settings === array('post_status'=>'publish','has_password'=>false), 'Archive pagination counts published, password-free records only.');
$query->main = false; $query->settings = array();
foreach ($actions['pre_get_posts'] as $callback) $callback($query);
check($query->settings === array(), 'Secondary queries keep their existing scope.');
$query->main = true; $geo_is_admin = true;
foreach ($actions['pre_get_posts'] as $callback) $callback($query);
check($query->settings === array(), 'Administrative content queries remain unchanged.');
echo "Public category query scope passed.\n";
