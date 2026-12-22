<?php
define('ABSPATH',sys_get_temp_dir().'/lux-root-test-'.bin2hex(random_bytes(6)).'/');mkdir(ABSPATH);
$options=['luxureat_root_metadata_dirty'=>'first'];$hooks=[];$reads=0;$availability=['zh'=>true,'en'=>true];
$fixture=['zh'=>['cms_kind'=>'page','lang'=>'zh','native_id'=>1,'indexable'=>true,'title'=>'Chinese fixture','description'=>'Current Chinese description'],'en'=>['cms_kind'=>'page','lang'=>'en','native_id'=>2,'indexable'=>true,'title'=>'English fixture','description'=>'Current English description']];
function add_action($name,$callback,...$args){$GLOBALS['hooks'][$name][]=$callback;}
function get_option($name,$default=false){return$GLOBALS['options'][$name]??($name==='blog_public'?'1':($name==='wpseo_titles'?['website_name'=>'Fixture']:$default));}
function update_option($name,$value,...$args){$GLOBALS['options'][$name]=$value;}
function wp_generate_uuid4(){return bin2hex(random_bytes(16));}
function wp_mkdir_p($path){return is_dir($path)||mkdir($path,0755,true);}
function trailingslashit($v){return rtrim($v,'/').'/';}
function rest_url($path){return home_url('/wp-json/'.$path);}
function add_query_arg($key,$value,$url){return $url.'?'.$key.'='.$value;}
function home_url($path=''){return'https://example.test'.$path;}
function wp_json_encode($v,$flags=0){return json_encode($v,$flags);}
function luxureat_static_seo_catalog(){
    $GLOBALS['reads']++;
    if(!empty($GLOBALS['edit_during_publish'])){$GLOBALS['edit_during_publish']=false;$GLOBALS['options']['luxureat_root_metadata_dirty']='newest-edit';}
    return$GLOBALS['fixture'];
}
function luxureat_route_seo_text($route){return $GLOBALS['fixture'][$route];}
function luxureat_reset_render_indexes(){unset($GLOBALS['luxureat_migration_page_index']);}
function luxureat_content_route_available($route){return$GLOBALS['availability'][$route]??false;}
function luxureat_seo_canonical($post,$route){return home_url('/'.$route.'/');}
function get_post($id){return(object)['ID'=>$id];}
function luxureat_seo_sitemap(){ $items=[];foreach(luxureat_static_seo_catalog()as$route=>$meta)if(luxureat_content_route_available($route))$items[]=$meta['title'];return implode('|',$items); }
function luxureat_content_changed($id){luxureat_queue_root_metadata();}
function check($ok,$message){if(!$ok)throw new RuntimeException($message);}
require __DIR__.'/../theme/root-metadata.php';
$init=$hooks['init'][0];
luxureat_static_publish_root_metadata();
check(get_option('luxureat_root_metadata_built')==='first','Initial files are generated from current native data');
$reads=0;$init();check($reads===0&&!isset($hooks['shutdown']),'Unchanged requests do not scan content or render any root metadata');
foreach($hooks['updated_option']as$callback)$callback('unrelated_setting');
check(!isset($hooks['shutdown']),'Unrelated options do not queue work');
$options['luxureat_root_metadata_dirty']='pending-edit';$init();
check(get_option('luxureat_root_metadata_dirty')==='pending-edit','Retrying pending work does not invent a new edit token');
unlink(ABSPATH.'llms.txt');$init();check(count($hooks['shutdown'])===1,'Missing files schedule one repair');
foreach($hooks['updated_option']as$callback)$callback('blog_public');
check(get_option('luxureat_root_metadata_dirty')!=='pending-edit','An actual edit after an init retry still marks new work');
foreach($hooks['deleted_post_meta']as$callback)$callback(1,1,'_luxureat_migration_route');
check(count($hooks['shutdown'])===1,'Content and settings changes in the same request are batched');
$luxureat_migration_page_index=['stale'];$availability['zh']=false;$GLOBALS['luxureat_seo_catalog']=['stale'];$GLOBALS['luxureat_cms_posts']=['stale'];
($hooks['shutdown'][0])();
check(!str_contains(file_get_contents(ABSPATH.'llms.txt'),'Chinese fixture')&&!str_contains(file_get_contents(ABSPATH.'sitemap.xml'),'Chinese fixture'),'Withdrawn content is absent from repaired files');
check(!isset($luxureat_migration_page_index)&&$GLOBALS['luxureat_seo_catalog']===null&&$GLOBALS['luxureat_cms_posts']===[],'Publish resets stale in-request catalogs after deletions');
$reads=0;$init();check($reads===0,'Successful publication returns to a cheap unchanged request');
$options['luxureat_root_metadata_dirty']='editing';$lock=fopen(ABSPATH.'.well-known/.luxureat-metadata.lock','c');flock($lock,LOCK_EX);
$built=get_option('luxureat_root_metadata_built');luxureat_static_publish_root_metadata();
check(get_option('luxureat_root_metadata_built')===$built&&$reads===0,'Busy publishers keep pending work and do not render stale snapshots');
flock($lock,LOCK_UN);fclose($lock);
$edit_during_publish=true;luxureat_static_publish_root_metadata();
check(get_option('luxureat_root_metadata_built')==='editing'&&get_option('luxureat_root_metadata_dirty')==='newest-edit','A concurrent edit remains pending for the next request');
unlink(ABSPATH.'robots.txt');mkdir(ABSPATH.'robots.txt');set_error_handler(fn()=>true);
luxureat_static_publish_root_metadata();restore_error_handler();
check(get_option('luxureat_root_metadata_built')==='editing','A failed write never marks the latest edit as published');
rmdir(ABSPATH.'robots.txt');
foreach(['llms.txt','sitemap.xml','.well-known/ard.json','.well-known/.luxureat-metadata.lock']as$file)unlink(ABSPATH.$file);
rmdir(ABSPATH.'.well-known');rmdir(ABSPATH);
echo "PASS unchanged requests skip root rendering; edits/settings/deletions batch, missing files repair, locks avoid overlapping writers and failures/concurrent edits remain pending.\n";
