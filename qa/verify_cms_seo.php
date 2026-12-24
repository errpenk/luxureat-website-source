<?php
define('ABSPATH', __DIR__);
$actions = array();
function add_action($name, $callback, ...$args) { $GLOBALS['actions'][$name][] = $callback; }
function add_filter($name, $callback, ...$args) { $GLOBALS['filters'][$name][] = array($callback, $args); }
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
function get_posts($args) {
    check(($args['update_post_term_cache'] ?? true) === false, 'Route queries skip bulk taxonomy loading.');
    return array_values($GLOBALS['posts']);
}
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_post_stati() { return array('publish'=>'publish','draft'=>'draft','private'=>'private'); }
function get_post_meta($id,$key,$single) { return $GLOBALS['metadata'][$id][$key] ?? ''; }
function metadata_exists($type,$id,$key) { return array_key_exists($key,$GLOBALS['metadata'][$id] ?? array()); }
function wp_strip_all_tags($text) { return strip_tags($text); }
function wpseo_replace_vars($text,$post) { $GLOBALS['resolved_ids'][] = $post->ID ?? 0; return str_replace(array('%%title%%','%%term_title%%'),array($post->post_title ?? '',$post->name ?? ''),$text); }
function wp_get_post_terms($id, ...$args) { $GLOBALS['tag_reads'][] = $id; return array('Native tag'); }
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
function get_the_modified_date($format,$post) { return $post->fixture_modified ?? '2026-12-07T10:00:00+00:00'; }
function update_post_meta($id,$key,$value) { $GLOBALS['metadata'][$id][$key]=$value; }
function add_post_meta($id,$key,$value,$unique=false) { if (!$unique || !metadata_exists('post',$id,$key)) update_post_meta($id,$key,$value); }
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
$index = luxureat_static_seo_catalog(false);
check(!isset($index['en/blog/current']['title']) && empty($GLOBALS['resolved_ids']), 'Route indexing must not expand Yoast text.');
luxureat_cms_seo_overrides('en/blog/current', false);
luxureat_cms_seo_overrides('en/blog/current', false);
check($GLOBALS['resolved_ids'] === array(1,1), 'Only resolve the selected SEO pair once per request.');
$c = luxureat_static_seo_catalog();
check($c['en/product/current']['product_layout'] === 'product', 'Standard products use the product layout.');
$metadata[3]['_luxureat_product_data'] = json_encode(array_merge(json_decode($metadata[3]['_luxureat_product_data'], true), array('category'=>'caviar')));
$GLOBALS['luxureat_resolved_routes'] = array('stale layout');
$luxureat_seo_catalog = null;
$c = luxureat_static_seo_catalog();
check(!isset($GLOBALS['luxureat_resolved_routes']) && $c['en/product/current']['product_layout'] === 'product-caviar', 'A rebuilt native catalog drops stale layouts and honors an edited product category.');
check(empty($GLOBALS['tag_reads']), 'Building the route catalog must not query tags for every record.');
check(luxureat_cms_seo_overrides('en/blog/current', false)['title'] === $c['en/blog/current']['title'] && empty($GLOBALS['tag_reads']), 'Title and description need no tags.');
check(luxureat_cms_seo_overrides('en/blog/current')['keywords'] === array('Native tag') && $GLOBALS['tag_reads'] === array(1), 'Read only the requested post tags.');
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
function wp_sitemaps_get_max_urls($type) { return 2; }
function get_term_link($id, $taxonomy) { return 'https://example.test/category/' . $id . '/'; }
function wp_parse_id_list($ids) { return array_map('intval', (array) $ids); }
$category_args = $filters['wp_sitemaps_taxonomies_query_args'][0][0];
$geo_options['wpseo_taxonomy_meta']['category'] = [
    1 => ['wpseo_canonical'=>'https://example.test/category/1/'],
    2 => ['wpseo_canonical'=>'https://example.test/en/page/'],
    3 => ['wpseo_canonical'=>''],
];
check($category_args(['exclude'=>[4]], 'category')['exclude']===[4,2], 'Omit aliases while preserving existing exclusions, self canonicals and ordinary categories.');
check($category_args([], 'other')===[], 'Category canonicals do not change unrelated taxonomies.');
unset($geo_options['wpseo_taxonomy_meta']);
$core_urls = $filters['wp_sitemaps_posts_pre_url_list'][0][0];
$core_pages = $filters['wp_sitemaps_posts_pre_max_num_pages'][0][0];
$core_types = $filters['wp_sitemaps_post_types'][0][0];
$core_tax = $filters['wp_sitemaps_taxonomies'][0][0];
check($core_types(['page'=>1,'mailpoet_page'=>2,'post'=>3])===['page'=>1,'post'=>3], 'Exclude subscriber utilities without deleting any content.');
check($core_tax(['category'=>1,'post_tag'=>2,'post_format'=>3,'other'=>4])===['category'=>1,'other'=>4], 'Keep category archives and unrelated providers.');
check($core_pages(null,'post')===2 && $core_pages(null,'page')===1 && $core_pages(5,'post')===5, 'Pagination uses actual canonical counts and respects earlier filters.');
check(count($core_urls(null,'post',1))===2 && count($core_urls(null,'post',2))===1 && $core_urls(null,'post',3)===[], 'Paginate posts without leaking pages.');
check(array_column($core_urls(null,'page',1),'loc')===['https://example.test/en/page/'], 'Page sitemap includes only managed pages.');
check($core_urls(null,'other',1)===null && $core_urls([], 'page', 1)===[], 'Custom providers and earlier filters are preserved.');
$metadata[1]['_yoast_wpseo_canonical']='https://example.test/en/page/#dialog';
check($core_pages(null,'post')===1 && !str_contains(luxureat_seo_sitemap(),'#dialog'), 'Do not promote fragment links as documents or alternates.');
$metadata[1]['_yoast_wpseo_canonical']='javascript:alert(1)';check(luxureat_seo_canonical($posts[1],'en/blog/current')==='https://example.test/en/blog/current/', 'Reject invalid canonical protocol.');
$metadata[1]['_yoast_wpseo_canonical']='https://example.test/custom/';check(luxureat_seo_canonical($posts[1],'en/blog/current')==='https://example.test/custom/', 'Honor current canonical.');
$posts[2]->post_status='draft';$sitemap=luxureat_seo_sitemap();check(strpos($sitemap,'https://example.test/blog/current/')===false&&strpos($sitemap,'https://example.test/custom/')!==false,'Sitemap excludes protected peers and uses current canonical.');
$metadata[1]['_yoast_wpseo_canonical']='https://outside.test/current/';check(strpos(luxureat_seo_sitemap(),'<loc>https://outside.test/')===false,'Do not list an external canonical as an owned URL.');
$metadata[3]['_yoast_wpseo_meta-robots-noindex']='1';$luxureat_seo_catalog=null;check(strpos(luxureat_seo_sitemap(),'<loc>https://example.test/en/product/current/')===false,'Noindex records leave the sitemap.');
check($core_pages(null,'post')===0 && $core_urls(null,'post',1)===[], 'No draft, offsite canonical or noindex record leaks into the core sitemap.');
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
$home = luxureat_static_url('zh');
$website = array('@type'=>'WebSite', '@id'=>$home.'#website', 'url'=>$home, 'name'=>'Sample & co.（示例）',
    'publisher'=>array('@id'=>$home.'#organization'), 'alternateName'=>'Sample & co.（示例）');
$websites = array('@context'=>'https://schema.org', '@graph'=>array(
    array_replace($website, array('@type'=>'Organization')),
    array_replace($website, array('url'=>'https://outside.test/')),
    array_replace($website, array('@id'=>'https://outside.test/#website')),
    array_replace($website, array('url'=>$home.'another/')),
    array_replace($website, array('name'=>'Custom name')),
    array_replace($website, array('name'=>'')),
    array_replace($website, array('name'=>null)),
    array_diff_key($website, array('name'=>true)),
    $website,
));
$geo_options['wpseo_titles']['website_name'] = 'Sample & Co.（示例）';
$metadata[1]['baiduseo_geo_post']['form']['customSchemaJson'] = json_encode($websites);
$expected = $websites;
$expected['@graph'][8]['name'] = $geo_options['wpseo_titles']['website_name'];
check(luxureat_seo_geo_schema($posts[1]) === $expected, 'Only the current website case variant changes, preserving custom identities, fields and empty values.');
check(json_decode($metadata[1]['baiduseo_geo_post']['form']['customSchemaJson'], true) === $websites, 'Rendering does not rewrite saved GEO JSON.');
$geo_options['wpseo_titles']['website_name'] = '';
check(luxureat_seo_geo_schema($posts[1]) === $websites, 'An explicitly empty site name leaves GEO untouched.');
unset($geo_options['wpseo_titles']);
$single = array('@context'=>'https://schema.org', 'name'=>'FIXTURE SITE') + $website;
check(luxureat_geo_website_name($single) === array_replace($single, array('name'=>get_bloginfo('name'))), 'Without Yoast, a standalone WebSite follows the WordPress site name.');
$metadata[1]['baiduseo_geo_post'] = $metadata[4]['baiduseo_geo_page'];
$office = array('@type'=>'Organization', '@id'=>luxureat_static_url('zh').'#organization',
    'address'=>array('@type'=>'PostalAddress', 'streetAddress'=>'12 Example Road', 'postalCode'=>'00001'));
$branch = $office;
$branch['address']['streetAddress'] = '34 Example Road';
$partner = array_replace($office, array('@id'=>'https://partner.test/#organization'));
$omitted = $office;
unset($omitted['address']['postalCode']);
$custom_offices = array('@context'=>'https://schema.org', '@graph'=>array($branch,$partner,$omitted,$office));
$metadata[4]['baiduseo_geo_page']['form']['customSchemaJson'] = json_encode($custom_offices);
check(luxureat_seo_geo_schema($posts[4], 'en/page') === $custom_offices, 'Missing common settings preserve custom graphs.');
$geo_options['baiduseo_geo_common']['form'] = array('companyAddress'=>'12 Example Road', 'postalCode'=>'00222');
$expected_offices = $custom_offices;
$expected_offices['@graph'][3]['address']['postalCode'] = '00222';
check(luxureat_seo_geo_schema($posts[4], 'en/page') === $expected_offices, 'Only the matching site office uses the common postal code.');
$geo_options['baiduseo_geo_common']['form']['postalCode'] = '';
unset($expected_offices['@graph'][3]['address']['postalCode']);
check(luxureat_seo_geo_schema($posts[4], 'en/page') === $expected_offices, 'Clearing the common postal code removes stale copies.');
unset($geo_options['baiduseo_geo_common']['form']);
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
$posts[1]->post_password = '';
$previous_geo = $metadata[1]['baiduseo_geo_post'];
$before = clone $posts[1]; $before->post_content = 'Original text';
$after = clone $before; $after->fixture_modified = '2026-12-09T12:15:00+00:00';
$record_date = $actions['post_updated'][0];
$record_date(1,$after,$before);
check(luxureat_blog_modified_date($after) === get_the_modified_date('c',$before),'Metadata-only edits preserve the historical content date.');
$after->post_content = 'Revised text'; $record_date(1,$after,$before);
$article_node = array('@type'=>'Article','url'=>'https://example.test/en/blog/current/','datePublished'=>'original','dateModified'=>'stale');
$other_node = array_merge($article_node,array('url'=>'https://example.test/other/'));
$custom = array('@context'=>'https://schema.org','@graph'=>array($other_node,$article_node));
$metadata[1]['baiduseo_geo_post']['form']['customSchemaJson'] = json_encode($custom);
$fixed = luxureat_seo_geo_schema($posts[1]);
check($fixed['@graph'][0] === $other_node && $fixed['@graph'][1]['datePublished']==='original' && $fixed['@graph'][1]['dateModified']===$after->fixture_modified,'Update only the current article and preserve its publication date.');
$active = $fixed['@graph'][1];
check($active['headline'] === luxureat_seo_text($posts[1], '_yoast_wpseo_title', $posts[1]->post_title)
    && $active['name'] === $active['headline'] && $active['image'] === luxureat_seo_image($posts[1])
    && $active['description'] === luxureat_seo_text($posts[1], '_yoast_wpseo_metadesc', $posts[1]->post_excerpt), 'Article graph follows the published SEO fields and image.');
$metadata[1]['baiduseo_geo_post'] = $previous_geo;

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

function luxureat_current_route() { $path = luxureat_static_current_path(); return luxureat_static_aliases()[$path] ?? $path; }
function esc_attr($value) { return htmlspecialchars($value, ENT_QUOTES, 'UTF-8'); }
function esc_url($value) { return esc_attr($value); }
function get_bloginfo($key) { return 'Fixture site'; }
function wp_json_encode($value, $flags=0) { return json_encode($value, $flags); }
$functions = file_get_contents(__DIR__.'/../theme/functions.php');
preg_match('/function luxureat_static_seo_head\(\) \{.*?\n\}/s', $functions, $head);
check(!empty($head), 'SEO head callback exists.');
eval($head[0]);
foreach (array(8=>'en/product',9=>'zh/product') as $id=>$product_route) {
    $posts[$id] = (object) array('ID'=>$id,'post_type'=>'page','post_status'=>'publish','post_password'=>'','post_title'=>'Fixture products','post_excerpt'=>'Fixture summary');
    $metadata[$id] = array('_luxureat_migration_route'=>$product_route,'_luxureat_lang'=>$id===8?'en':'zh','_luxureat_translation_id'=>$id===8?9:8);
}
$luxureat_seo_catalog = null;
$base = array('index'=>true,'follow'=>true,'max-image-preview'=>'large','max-snippet'=>-1);
foreach (array('en/product','zh/product') as $route) {
    $_GET = array();
    check(luxureat_seo_robots($base) === $base, 'Product landing pages retain existing Yoast directives.');
    ob_start(); luxureat_static_seo_head(); $normal_head = ob_get_clean();
    check(substr_count($normal_head, 'hreflang=') === 2, 'Canonical product pages retain reciprocal language links.');
    $_GET = array('category'=>'fixture');
    $filtered = luxureat_seo_robots($base);
    check(!isset($filtered['index']) && $filtered['noindex'] && $filtered['follow'] && $filtered['max-image-preview']==='large', 'Filtered pages add noindex without losing Yoast preview or follow settings.');
    ob_start(); luxureat_static_seo_head(); $filtered_head = ob_get_clean();
    check(!str_contains($filtered_head, 'hreflang=') && !str_contains($filtered_head, 'name="robots"'), 'Filtered pages have no language cluster or second robots tag.');
    preg_match('/<link rel="canonical"[^>]+>/', $normal_head, $normal_canonical);
    check(str_contains($filtered_head, $normal_canonical[0]), 'Filtered canonical remains the product landing page.');
}
$route = 'en/product'; $_GET = array('utm_source'=>'fixture');
check(luxureat_seo_robots($base)===$base, 'Unrelated query parameters do not block indexing.');
$metadata[8]['_yoast_wpseo_meta-robots-noindex']='1';
$metadata[8]['_yoast_wpseo_meta-robots-nofollow']='1';
$metadata[8]['_yoast_wpseo_meta-robots-adv']='noimageindex, noarchive, nosnippet, invalid';
$luxureat_seo_catalog=null;
$restricted=luxureat_seo_robots($base);
check($restricted['noindex'] && $restricted['nofollow'] && $restricted['noimageindex'] && $restricted['noarchive'] && $restricted['nosnippet'] && !isset($restricted['index']) && !isset($restricted['follow']) && !isset($restricted['invalid']), 'Native Yoast restrictions remain authoritative and remove opposite directives.');
$metadata[8]['_yoast_wpseo_meta-robots-noindex']='';$metadata[8]['_yoast_wpseo_meta-robots-nofollow']='';$metadata[8]['_yoast_wpseo_meta-robots-adv']='';$luxureat_seo_catalog=null;
$privacy=array('noindex'=>true,'nofollow'=>true,'max-image-preview'=>'large');
check(luxureat_seo_robots($privacy)===$privacy, 'Existing privacy restrictions are never weakened.');
$route='en/product/current';$metadata[3]['_yoast_wpseo_meta-robots-noindex']='';$luxureat_seo_catalog=null;$_GET=array('category'=>'fixture');
check(luxureat_seo_robots($base)===$base, 'Product detail pages are not treated as filtered collection pages.');
$route='unknown';$_GET=array('category'=>'fixture');
check(luxureat_seo_robots($base)===$base, 'Unmanaged routes keep their own robots handling.');
$route='en/product';$posts[8]->post_status='private';
check(luxureat_seo_robots($privacy)===$privacy, 'Protected routes retain their access-aware directives.');
check($filters['wp_robots']===array(array('luxureat_seo_robots',array(PHP_INT_MAX))), 'Route restrictions merge after the Yoast core robots integration.');
echo "Unified robots, Yoast restrictions, query scope and canonical hreflang passed.\n";

require_once __DIR__.'/../theme/recipe-runtime.php';
$recipe = (object) array('ID'=>93,'post_type'=>'post','post_status'=>'publish','post_password'=>'','post_title'=>'Test','post_excerpt'=>'New preview');
$recipe->post_content = '<p>Time: 10 min · Difficulty: Easy · Serves: 3</p><h2>Ingredients</h2><ul><li>1 <a href="/">fruit</a></li></ul><h2>Method</h2><ol><li>Slice.</li></ol>';
$graph = array('@context'=>'https://schema.org','@graph'=>array(
    array('@type'=>'Recipe','url'=>'https://example.test/other/','description'=>'Keep me'),
    array('@type'=>'Recipe','url'=>'https://example.test/en/recipe/test/','description'=>'Old','recipeInstructions'=>array('Old'),'image'=>'photo'),
));
$metadata[93] = array('_luxureat_kind'=>'recipe','_luxureat_route'=>'en/recipe/test','baiduseo_geo_post'=>array(
    'activeSchemaMode'=>'custom','enabled'=>true,'form'=>array('customSchemaJson'=>json_encode($graph))));
check(luxureat_seo_geo_schema($recipe)===$graph, 'Unmarked recipes preserve custom fields.');
$recipe->post_content = str_replace('<ol>', '<ol data-lux-recipe-schema="1">', $recipe->post_content);
$linked = luxureat_seo_geo_schema($recipe)['@graph'];
check($linked[0]===$graph['@graph'][0] && $linked[1]['image']==='photo', 'Preserve unrelated nodes and image.');
check($linked[1]['description']==='New preview' && $linked[1]['recipeIngredient']===array('1 fruit') &&
    $linked[1]['recipeInstructions']===array(array('@type'=>'HowToStep','text'=>'Slice.')) &&
    $linked[1]['totalTime']==='PT10M' && $linked[1]['recipeYield']==='3', 'Recipe data matches the current post.');
$metadata[93]['_yoast_wpseo_metadesc']='Revised description';
$recipe->post_content='<h2>制作步骤</h2><ol data-lux-recipe-schema="1"><li>切片。</li></ol>';
$linked = luxureat_seo_geo_schema($recipe)['@graph'][1];
check($linked['description']==='Revised description' && $linked['recipeInstructions'][0]['text']==='切片。' &&
    !isset($linked['recipeIngredient']) && !isset($linked['recipeYield']), 'Use Yoast, parse localised steps and honour removed fields.');
