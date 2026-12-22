<?php
define('ABSPATH', __DIR__);
$queries = array('wp_block' => 0, 'page' => 0);
function add_action($name, $fn) { $GLOBALS['hooks'][$name][] = $fn; }
function add_filter() {}
function get_post($id) { return null; }
function get_post_stati() { return array('publish'=>true, 'draft'=>true, 'private'=>true); }
function get_post_meta($id, $key, $single) {
    $values = (array) ($GLOBALS['fields'][$id][$key] ?? array());
    return $single ? ($values[0] ?? '') : $values;
}
function get_posts($args) {
    $GLOBALS['queries'][$args['post_type']]++;
    if ($args['post_type'] === 'page') return $GLOBALS['pages'];
    $roles = (array) $args['meta_query'][0]['value'];
    $lang = $args['meta_query'][1]['value'];
    return array_values(array_filter($GLOBALS['blocks'], function ($p) use ($roles, $lang) {
        return array_intersect($roles, get_post_meta($p->ID, '_luxureat_shared_role', false)) &&
            in_array($lang, get_post_meta($p->ID, '_luxureat_lang', false), true);
    }));
}
function luxureat_cms_posts($kind) { return $GLOBALS['cards']; }
function _prime_post_caches($ids, $terms, $meta) { $GLOBALS['batches'][] = array($ids, $terms, $meta); }
function luxureat_static_seo_catalog() { return array('item'=>array('cms_kind'=>'product','cms_source'=>'zh-item','lang'=>'zh')); }
function luxureat_cms_post() { return $GLOBALS['cards'][0]; }
function do_blocks($body) { return $body; }
function rest_url($url) { return $url; }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
function fixture($id, $lang = 'zh', $status = 'publish', $password = '') {
    $GLOBALS['fields'][$id]['_luxureat_lang'] = $lang;
    return (object) array('ID'=>$id, 'post_status'=>$status, 'post_password'=>$password, 'post_content'=>'fixture-' . $id);
}
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/page-migration.php';
require __DIR__ . '/../theme/shared-content.php';

$pages = array(fixture(1), fixture(2));
$fields[1]['_luxureat_migration_route'] = $fields[2]['_luxureat_migration_route'] = 'zh';
for ($i = 0; $i < 10; $i++) check(luxureat_migration_pages()['zh']->ID === 1, 'Preserve route precedence');
check($queries['page'] === 1, 'One page query per request');
unset($fields[1]['_luxureat_migration_route']);
$hooks['deleted_post_meta'][0](1, 1, '_luxureat_migration_route');
check(luxureat_migration_pages()['zh']->ID === 2, 'Deleted route identity refreshed');
$pages = array();
$hooks['deleted_post'][0](2);
check(!luxureat_migration_pages() && !luxureat_migration_pages() && $queries['page'] === 3, 'Empty index reused');

$blocks = array(fixture(3), fixture(4, 'en'), fixture(5, 'zh', 'draft'), fixture(6, 'zh', 'publish', 'pw'), fixture(7), fixture(8), fixture(9));
foreach (array(3=>'header-logo', 4=>'header-logo', 5=>'newsletter', 6=>'footer-contact', 7=>'footer-brand', 8=>'footer-brand', 9=>'seasonal-welcome') as $id=>$role) {
    $fields[$id]['_luxureat_shared_role'] = $role;
}
check(luxureat_shared_payload('zh')['welcomeHtml'] === 'fixture-9', 'Welcome shares the language lookup');
check(luxureat_shared_html('header-logo', 'zh') === 'fixture-3', 'Correct language');
foreach (array('newsletter', 'footer-contact', 'footer-social', 'footer-bottom', 'footer-brand') as $role) {
    check(luxureat_shared_html($role, 'zh') === '', 'No draft, protected, missing or ambiguous block');
}
check($queries['wp_block'] === 1 && luxureat_shared_post('newsletter', 'zh', false)->ID === 5, 'One lookup, separate editor access');
check(luxureat_shared_payload('en')['welcomeHtml'] === '', 'No cross-language welcome fallback');
check(luxureat_shared_html('header-logo', 'en') === 'fixture-4' && $queries['wp_block'] === 2, 'Separate language index');
$blocks[0] = fixture(3, 'zh', 'private');
$hooks['clean_post_cache'][0](3);
check(luxureat_shared_html('header-logo', 'zh') === '', 'No stale published block');
$fields[3]['_luxureat_shared_role'] = array('header-logo', 'footer-social');
luxureat_shared_payload('zh');
check(!isset($GLOBALS['luxureat_shared_index']['zh']), 'Malformed identity uses original role queries');
$hooks['switch_blog'][0]();
check(!isset($GLOBALS['luxureat_migration_page_index']), 'Reset on site change');

$cards = array(fixture(10), fixture(11), fixture(12), fixture(13, 'en'), fixture(14, 'zh', 'draft'), fixture(15, 'zh', 'publish', 'pw'));
foreach (array(101, 102, 101, 103, 104, 105) as $i=>$cover) $fields[10+$i]['_thumbnail_id'] = $cover;
check(luxureat_card_posts('product', 'zh') === $cards && $batches === array(array(array(101, 102), false, true)), 'Only distinct public covers in the right language, preserving card order');
$fields[10]['_luxureat_source_id'] = 'zh-item';
$fields[10]['_luxureat_product_data'] = '{"id":"item"}';
check(luxureat_content_route_available('item'), 'Product availability needs no thumbnail or excerpt rendering');
$fields[10]['_luxureat_product_data'] = '{"id":"item","storyMedia":[{"ratio":0}]}';
check(!luxureat_content_route_available('item') && !luxureat_product_record($cards[0]), 'Card and route reject invalid data together');
echo "PASS request-scoped reads, invalidation, language and status isolation, thumbnail batching and route checks.\n";
