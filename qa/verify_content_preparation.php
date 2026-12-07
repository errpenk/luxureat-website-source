<?php
define('ABSPATH', __DIR__);
$hooks=[];$native_hooks=[];
function add_action($name,$callback,...$args){$GLOBALS['hooks'][$name][]=$callback;}
function add_filter(...$args){$GLOBALS['native_hooks'][]=$args;}
function remove_filter(...$args){}
function current_user_can($cap){return !in_array($cap,$GLOBALS['denied']??[],true);}
function check_admin_referer($action){throw new RuntimeException('Invalid nonce');}
function wp_die($message,...$args){throw new RuntimeException($message);}
function check($ok,$message){if(!$ok)throw new LogicException($message);}
require __DIR__.'/../scripts/templates/content-preparation.php';
check(array_keys($hooks)===['admin_menu','admin_post_luxureat_native_prepare'],'Only the tools page and explicit administrator POST are registered.');
foreach(['manage_options','upload_files','unfiltered_html']as$cap){$GLOBALS['denied']=[$cap];try{$hooks['admin_post_luxureat_native_prepare'][0]();throw new LogicException('Capability guard missing');}catch(RuntimeException$e){check($e->getMessage()==='Permission denied.','Require every migration capability before any preparation code loads.');}}
$GLOBALS['denied']=[];try{$hooks['admin_post_luxureat_native_prepare'][0]();throw new LogicException('Nonce guard missing');}catch(RuntimeException$e){check($e->getMessage()==='Invalid nonce','Reject missing nonce before any data access.');}
require __DIR__.'/../scripts/templates/content-preparation/functions.php';
check(count($hooks)===2&&count($native_hooks)===0,'Preparation definitions add no public, automatic migration or request shutdown hooks.');
check(function_exists('luxureat_prepare_seed_page_media')&&function_exists('luxureat_prepare_seed_seo')&&!function_exists('luxureat_seed_page_media'),'Preparation helpers are isolated from the active renderer.');
$steps=luxureat_preparation_steps();check(count($steps)===22&&end($steps)==='legacy_media','Media and content precede final native SEO association.');
$body=file_get_contents(__DIR__.'/../scripts/templates/content-preparation/content-seed.php');
check(strpos($body,"get_option('luxureat_seed_log'")!==false&&strpos($body,"'_luxureat_product_data'")!==false,'Preserve actual native options and metadata keys.');
$controls=file_get_contents(__DIR__.'/../scripts/templates/content-preparation/page-media.php');
check(strpos($controls,"realpath(get_template_directory() . '/pages')")!==false&&strpos($controls,"array('zh', 'en', 'zh/product', 'en/product')")!==false,'Resolve audited control templates from the active theme and only the four reviewed routes.');
echo "PASS isolated admin-only preparation, all capabilities/nonce guards, original metadata keys, no automatic public hooks and ordered bounded migration steps.\n";

$seo=file_get_contents(__DIR__.'/../scripts/templates/content-preparation/native-seo.php');
check(preg_match('~foreach \(\$values as \$key=>\$value\) \{(.*?)\n            \}~s',$seo,$match)===1,'Native SEO storage loop exists.');
$store=[];$discard=false;$writes=0;
function metadata_exists($type,$id,$key){return array_key_exists($key,$GLOBALS['store']);}
function get_post_meta($id,$key,$single){return$GLOBALS['store'][$key]??'';}
function wp_slash($value){return$value;}
function add_post_meta($id,$key,$value,$unique){$GLOBALS['writes']++;if($GLOBALS['discard']||!is_string($value))return true;$GLOBALS['store'][$key]=$value;return 1;}
$post=(object)['ID'=>42];$values=['_yoast_wpseo_opengraph-image-id'=>123];$fields=[];eval('foreach ($values as $key=>$value) {'.$match[1].'}');
check(($store['_yoast_wpseo_opengraph-image-id']??null)==='123'&&$writes===1,'Yoast text sanitizers receive string IDs that actually persist.');
$store=[];$discard=true;$fields=[];
try{eval('foreach ($values as $key=>$value) {'.$match[1].'}');throw new LogicException('Discarded metadata must stop the batch');}catch(RuntimeException$e){check(strpos($e->getMessage(),'SEO field was not persisted;')===0&&$fields===[],'A true filter return is not proof of persistence; stop before counting or retrying.');}
$store=['_yoast_wpseo_opengraph-image-id'=>''];$writes=0;$fields=[];eval('foreach ($values as $key=>$value) {'.$match[1].'}');check($writes===0&&$fields===[],'Retain existing intentional empty values.');
echo"PASS Yoast string-ID compatibility, actual metadata readback, discarded-write stop and existing-empty preservation.\n";
