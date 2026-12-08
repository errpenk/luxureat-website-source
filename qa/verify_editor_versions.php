<?php
define('ABSPATH', __DIR__);
$hooks=[];$meta=[];$filters=[];$boxes=[];
class WP_Error { function __construct(...$args) {} }
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action($hook,$callback,...$args) { $GLOBALS['hooks'][$hook][]=$callback; }
function add_filter($hook,$callback,...$args) { $GLOBALS['filters'][$hook][]=$callback; }
function add_meta_box($id,$title,$callback,...$args) { $GLOBALS['boxes'][$id]=$callback; }
function get_post_meta($id,$key,$single=true) { return $GLOBALS['meta'][$id][$key]??''; }
function update_post_meta($id,$key,$value,$before=null) {
    if (!empty($GLOBALS['race']) && $key===$GLOBALS['race']) { $GLOBALS['meta'][$id][$key]='{"custom":"Concurrent value"}';return false; }
    if ($before!==null && get_post_meta($id,$key)!==$before) return false;
    $GLOBALS['meta'][$id][$key]=$value;return true;
}
function wp_is_post_revision(...$args) { return false; }function wp_is_post_autosave(...$args) { return false; }
function current_user_can(...$args) { return true; }function wp_verify_nonce(...$args) { return $GLOBALS['nonce_valid']??true; }
function wp_unslash($v) { return $v; }function wp_slash($v) { return $v; }function wp_json_encode($v,$flags=0) { return json_encode($v,$flags); }
function sanitize_text_field($v) { return strip_tags($v); }function sanitize_textarea_field($v) { return strip_tags($v); }
function esc_url_raw($v,...$args) { return $v; }function esc_attr($v) { return htmlspecialchars($v,ENT_QUOTES); }
function esc_html($v) { return esc_attr($v); }function esc_textarea($v) { return esc_attr($v); }
function wp_generate_uuid4() { return bin2hex(random_bytes(16)); }
function wp_nonce_field(...$args) {}function checked(...$args) { return ''; }
function check($ok,$message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__.'/../theme/content-runtime.php';
$post=(object)['ID'=>1,'menu_order'=>0];
foreach (['blog','gallery','news'] as $kind) {
    $key='_luxureat_'.$kind.'_data';$field=$kind==='blog'?'column':($kind==='gallery'?'place':'author');
    $initial=['slug'=>'fixture','custom'=>'Keep manual data','column'=>'Old','width'=>100,'height'=>100,'place'=>['en'=>'Old'],'author'=>'Old','eventId'=>'fixture'];
    $meta[1]=['_luxureat_kind'=>$kind,'_luxureat_lang'=>'en',$key=>json_encode($initial),'_luxureat_news_category'=>'Old category','_luxureat_event_id'=>'fixture'];
    foreach($hooks['add_meta_boxes_post']as$callback)$callback($post);
    ob_start();$boxes['luxureat-'.$kind.'-presentation']($post);$html=ob_get_clean();
    preg_match('/name="luxureat_'.$kind.'\[version\]" value="([a-f0-9]{64})"/',$html,$version);
    check(isset($version[1]),$kind.' renders an editor version');
    $submit=function($input)use($kind,$post){$_POST=['luxureat_'.$kind.'_nonce'=>'fixture','luxureat_'.$kind=>$input];foreach($GLOBALS['hooks']['save_post_post']as$callback)$callback(1,$post);};
    $fresh=[$field=>'New','version'=>$version[1]];$submit($fresh);
    $saved=$meta[1][$key];$data=json_decode($saved,true);
    check(($field==='place'?$data[$field]['en']:$data[$field])==='New'&&$data['custom']==='Keep manual data',$kind.' saves current fields');
    $submit([$field=>'Stale','version'=>$version[1],'category'=>'Stale category','eventId'=>'stale']);
    check($meta[1][$key]===$saved&&$meta[1]['_luxureat_news_category']==='Old category'&&$meta[1]['_luxureat_event_id']==='fixture',$kind.' rejects stale main and secondary fields');
    $submit([$field=>'Missing version']);check($meta[1][$key]===$saved,$kind.' rejects pre-deploy forms without versions');
    $current=hash('sha256',$saved.($kind==='news'?'\0'.$meta[1]['_luxureat_news_category']:''));
    $race=$key;$submit([$field=>'Overwrite race','version'=>$current]);$race='';
    check($meta[1][$key]==='{"custom":"Concurrent value"}',$kind.' protects a write occurring after version validation');
    $meta[1][$key]=$saved;$nonce_valid=false;$submit([$field=>'Invalid nonce','version'=>$current]);$nonce_valid=true;
    check($meta[1][$key]===$saved,$kind.' retains nonce protection');
    if($kind==='news'){
        $race='_luxureat_news_category';$submit(['category'=>'Overwrite category race','version'=>$current]);$race='';
        check($meta[1]['_luxureat_news_category']==='{"custom":"Concurrent value"}','Competing category-only saves compare the previous category');
        $meta[1][$key]=$saved;$meta[1]['_luxureat_news_category']='';
        $race=$key;$submit(['category'=>'New category','version'=>hash('sha256',$saved.'\0')]);$race='';
        check($meta[1]['_luxureat_news_category']==='','Category-only edits from an empty category still pass the JSON compare-and-save gate');
        $meta[1][$key]=$saved;$meta[1]['_luxureat_news_category']='New category';$submit(['category'=>'Old category','version'=>$current]);
        check($meta[1]['_luxureat_news_category']==='New category','A category-only change invalidates old news forms');
    }
}
check(count($filters['redirect_post_location'])>=9,'Stale and racing saves report errors');
echo "PASS blog/news/gallery rendered versions, stale tabs, missing versions, category-only edits, nonce checks and compare-and-save race protection.\n";
