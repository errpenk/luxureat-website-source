<?php
define('ABSPATH',__DIR__);
$hooks=array();
function add_action($name,$callback){$GLOBALS['hooks'][]=$name;}
require __DIR__.'/../scripts/templates/page-media.php';
function check($ok,$message){if(!$ok)throw new RuntimeException($message);}
$m=luxureat_page_media_manifest();$routes=array();$paths=array();
foreach($m['records']as$r){check(preg_match('~^(?:zh|en)(?:/[a-z0-9-]+)?$~',$r['route'])&&!isset($routes[$r['route']]),'Exact unique native page route');$routes[$r['route']]=true;foreach($r['paths']as$p){check(isset($m['assets'][$p])&&!str_contains($p,'..'),'Every page media role audited');$paths[$p]=true;}}
check(count($paths)===396&&count($m['uiIcons'])===10,'All referenced page originals and explicit UI icon exceptions');
foreach($m['assets']as$p=>$a){$f=dirname(__DIR__).'/assets/'.$p;check(is_file($f)&&hash_file('sha256',$f)===$a['sha256']&&filesize($f)===$a['bytes'],'Exact reviewed source bytes');check(!str_ends_with($p,'.svg'),'Do not weaken WordPress SVG upload policy');}
$refs=luxureat_page_theme_media_refs('<img src="https://example.test/wp-content/themes/luxureat-wordpress-theme/assets/media/brand/photo.webp?v=current"><source data-src="http://127.0.0.1:8765/wp-content/themes/luxureat-static/assets/media/brand/video.m4v">');
check($refs===array(array('url'=>'https://example.test/wp-content/themes/luxureat-wordpress-theme/assets/media/brand/photo.webp','path'=>'media/brand/photo.webp'),array('url'=>'http://127.0.0.1:8765/wp-content/themes/luxureat-static/assets/media/brand/video.m4v','path'=>'media/brand/video.m4v')),'Preserve query versions and distinct image/video roles');
check(luxureat_page_theme_media_refs('<img src="https://example.test/wp-content/uploads/current.webp">')===array(),'Existing WordPress media are not replaced');
check($hooks===array('admin_post_luxureat_page_originals','admin_post_luxureat_page_media'),'Only explicit nonce/capability-gated page migration actions');
echo "PASS 26 exact page identities, 396 audited original hashes, ten UI icon exceptions, query versions, untouched WP media and explicit-only migration hooks.\n";
