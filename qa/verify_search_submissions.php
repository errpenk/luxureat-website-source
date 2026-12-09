<?php
define('ABSPATH', __DIR__); define('ARRAY_A', 'ARRAY_A'); define('MINUTE_IN_SECONDS', 60);
$options = array('blog_public'=>'1', 'baiduseo_zz'=>array('status'=>'1', 'pingtai'=>'1', 'zz_link'=>'https://example.test/submit?site=example.test&#038;token=secret'));
$meta = array(); $posts = array(); $catalog = array(); $transients = array(); $hooks = array(); $wp_filter = array(); $raw = null; $calls = array(); $today = '2026-12-09'; $licensed = true;
class WP_Error { public function __construct(...$args) {} }
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action($name, $handler, $priority=10, $args=1) { $GLOBALS['hooks'][$name][$priority][] = $handler; }
function remove_action($name, $handler, $priority=10) {
    foreach ($GLOBALS['hooks'][$name][$priority] ?? array() as $i=>$h) if ($h === $handler) unset($GLOBALS['hooks'][$name][$priority][$i]);
    foreach ($GLOBALS['wp_filter'][$name]->callbacks[$priority] ?? array() as $i=>$h) if ($h['function'] === $handler) unset($GLOBALS['wp_filter'][$name]->callbacks[$priority][$i]);
}
function do_action($name, ...$args) { foreach ($GLOBALS['hooks'][$name] ?? array() as $handlers) foreach ($handlers as $handler) $handler(...$args); }
function get_option($key, $default=false) { return $key === 'baiduseo_my_minute_task' ? ($GLOBALS['raw'] ? maybe_unserialize($GLOBALS['raw']['option_value']) : $default) : ($GLOBALS['options'][$key] ?? $default); }
function update_option($key, $value, $autoload=false) { $GLOBALS['options'][$key] = $value; }
function current_time($format) { return $GLOBALS['today']; }
function get_transient($key) { return $GLOBALS['transients'][$key] ?? false; }
function set_transient($key, $value, $ttl) { check($ttl===900, 'Transient errors use a bounded backoff'); $GLOBALS['transients'][$key] = $value; }
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_post_meta($id, $key, $single=true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function get_permalink($p) { return $p->url; }
function wp_parse_url(...$args) { return parse_url(...$args); }
function home_url($path) { return 'https://example.test' . $path; }
function luxureat_static_seo_catalog() { return $GLOBALS['catalog']; }
function luxureat_static_url($route) { return 'https://example.test/' . $route . '/'; }
function luxureat_content_route_available($route) { return !in_array($route, $GLOBALS['unavailable'] ?? array(), true); }
function maybe_unserialize($value) { return is_string($value) && str_starts_with($value, 'a:') ? unserialize($value, array('allowed_classes'=>false)) : $value; }
function wp_cache_delete(...$args) {}
function wp_remote_retrieve_body($r) { return $r['body'] ?? ''; }
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
function queue($ids) { $GLOBALS['raw'] = array('option_id'=>17, 'option_value'=>serialize($ids)); }
function pending() { return get_option('baiduseo_my_minute_task', array()); }
class DB {
    public $options = 'test_options';
    public function prepare($sql, ...$args) { return array($sql, $args); }
    public function get_row($sql, $format) { return $GLOBALS['raw']; }
    public function query($q) {
        check(str_contains($q[0], 'BINARY option_value'), 'Atomic snapshot claim');
        if (!empty($GLOBALS['claim_lost'])) return 0;
        if ($GLOBALS['raw']['option_value'] !== $q[1][2]) return 0;
        $GLOBALS['raw'] = null;
        if (!empty($GLOBALS['concurrent_id'])) baiduseo_cron_ts::enqueue($GLOBALS['concurrent_id']);
        return 1;
    }
}
$wpdb = new DB();
class baiduseo_kp { public static function baiduseo_wzt_log() { return $GLOBALS['licensed']; } }
class baiduseo_cron_ts {
    public function baiduseo_my_minute_task() {}
    public static function enqueue($id) { $ids=pending(); if (!in_array($id,$ids,true)) $ids[]=$id; queue($ids); }
}
class baiduseo_zz {
    public static function bdts($urls) {
        $GLOBALS['calls'][] = $urls;
        if (!empty($GLOBALS['throw'])) throw new RuntimeException('Unexpected transport exception');
        do_action('http_api_debug', $GLOBALS['response'], 'response', 'test', array(), 'https://example.test/submit?site=example.test&token=secret');
    }
}
class BWT_IndexNow_Admin {
    public function on_post_published($new, $old, $post) { $GLOBALS['indexnow_receipts'][]=array($new,$old,$post->url,get_post_meta($post->ID,'_yoast_wpseo_meta-robots-noindex')); }
}
require __DIR__ . '/../theme/search-submissions.php';
foreach (range(1,12) as $id) {
    $route='blog/item-' . $id;
    $posts[$id]=(object)array('ID'=>$id,'post_type'=>'post','post_status'=>'publish','post_password'=>'','url'=>luxureat_static_url($route));
    $catalog[$route]=array('indexable'=>true);
}
$response=array('body'=>json_encode(array('success'=>1,'remain'=>10)));
$posts[2]->post_type='page'; $meta[2]['_yoast_wpseo_meta-robots-noindex']='1';
$posts[3]->post_status='draft'; $posts[4]->post_password='protected'; $meta[5]['_yoast_wpseo_canonical']='https://external.test/page/';
$posts[6]->url=$posts[1]->url . '#reader';
queue(array(1,6,2,3,4,5)); luxureat_process_baidu_updates();
check($calls===array(array($posts[1]->url)) && pending()===array(), 'Canonical page URL only; fragment aliases deduplicated and noindex/draft/protected/external records excluded');
$posts[2]->post_status='publish';unset($meta[2]);check(luxureat_baidu_update_url(2)===$posts[2]->url,'Native pages supported');
$options['blog_public']='0';check(luxureat_baidu_update_url(2)==='','Private site excluded');$options['blog_public']='1';
$options['baiduseo_bd_chao']=$today;queue(array(1,2));$before=$raw;$calls=array();luxureat_process_baidu_updates();
check($raw===$before && !$calls,'Exhausted quota preserves tasks without sending requests');
$today='2026-12-10';luxureat_process_baidu_updates();check(count($calls)===2 && !pending(),'Next day resumes queued updates');
$response=array('body'=>json_encode(array('success'=>1,'remain'=>0)));queue(array(1,2));$calls=array();luxureat_process_baidu_updates();check(pending()===array(2) && count($calls)===1,'The last successful quota slot retains remaining work without another request');unset($options['baiduseo_bd_chao']);
$response=array('body'=>json_encode(array('error'=>400,'message'=>'over quota')));queue(array(1,2));$calls=array();luxureat_process_baidu_updates();
check(pending()===array(1,2) && count($calls)===1 && $options['baiduseo_bd_chao']===$today,'First quota error retains failed and remaining updates');
unset($options['baiduseo_bd_chao']);$response=new WP_Error();queue(array(1,2));luxureat_process_baidu_updates();
check(pending()===array(1,2) && get_transient('luxureat_baidu_update_backoff'),'Transport failures retain tasks and pause');
$transients=array();$throw=true;queue(array(1,2));luxureat_process_baidu_updates();check(pending()===array(1,2),'Transport exceptions retain tasks');$throw=false;
$transients=array();$response=array('body'=>json_encode(array('success'=>1)));queue(array(1));$concurrent_id=2;luxureat_process_baidu_updates();check(pending()===array(2),'Concurrent editor saves survive successful processing');unset($concurrent_id);
queue(array(1));$claim_lost=true;$before=$raw;luxureat_process_baidu_updates();check($raw===$before,'A competing worker cannot consume the same snapshot');$claim_lost=false;
$licensed=false;luxureat_process_baidu_updates();check($raw===$before,'Existing license validation is preserved');$licensed=true;
queue(array(7,8,9,10,11,12));$calls=array();luxureat_process_baidu_updates();check(count($calls)===5 && pending()===array(12),'Bounded batches retain unprocessed updates');
$worker=new baiduseo_cron_ts();$unrelated=function(){};
$indexnow=new BWT_IndexNow_Admin();$wp_filter['transition_post_status']=(object)array('callbacks'=>array(10=>array(array('function'=>array($indexnow,'on_post_published')))));
$wp_filter['baiduseo_my_minute_task_hook']=(object)array('callbacks'=>array(10=>array(array('function'=>array($worker,'baiduseo_my_minute_task')),array('function'=>$unrelated))));
do_action('init');check(!empty($GLOBALS['luxureat_baidu_updates_active']) && count($wp_filter['baiduseo_my_minute_task_hook']->callbacks[10])===1,'Only the Baidu-only native worker is replaced; unrelated callbacks survive');
do_action('transition_post_status','publish','draft',$posts[2]);do_action('transition_post_status','publish','publish',$posts[2]);
$posts[2]->url='https://example.test/current-native-route/';$meta[2]['_yoast_wpseo_meta-robots-noindex']='1';
check(empty($indexnow_receipts),'IndexNow waits until WordPress and Yoast have finished saving');do_action('shutdown');
check($indexnow_receipts===array(array('publish','draft',$posts[2]->url,'1')),'One native IndexNow call per post uses final route and Yoast fields while preserving the original status transition');
unset($GLOBALS['luxureat_baidu_updates_active']);$options['baiduseo_zz']['pingtai']='1,5';do_action('init');check(empty($GLOBALS['luxureat_baidu_updates_active']),'Unrelated platform configurations are never taken over');
echo "PASS automatic Baidu page/post updates, quota rollover, retry retention/backoff, canonical/public/Yoast restrictions, batching and concurrent saves.\n";
