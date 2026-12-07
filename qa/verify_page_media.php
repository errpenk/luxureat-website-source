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
check($hooks===array('admin_post_luxureat_page_originals','admin_post_luxureat_page_media','admin_post_luxureat_page_controls'),'Only explicit nonce/capability-gated page migration actions');
echo "PASS 26 exact page identities, 396 audited original hashes, ten UI icon exceptions, query versions, untouched WP media and explicit-only migration hooks.\n";
function luxureat_migration_extract($source){preg_match('~<!-- lux:header:end -->(.*?)<!-- lux:footer:start -->~s',$source,$m);return $m[1];}
function is_wp_error($v){return false;}
$source='<section class="lux-newsletter" aria-labelledby="n"><img class="lux-newsletter-icon" src="https://example.test/newsletter-envelope-gold.svg" decoding="async"><div class="lux-newsletter-copy"><h2>Old source title</h2><p>Old source prose</p></div><form><label>Email</label><input><p data-newsletter-feedback></p></form></section>';
$native='<section class="lux-newsletter custom-native" data-lux-home-bg="https://example.test/wp-content/uploads/current.webp" aria-labelledby="n"><img class="lux-newsletter-icon" src="https://example.test/wp-content/uploads/custom.webp"><div class="lux-newsletter-copy"><h2>Current native title</h2><p>Current <em>native</em> prose</p></div><label>Email</label><p data-newsletter-feedback></p></section>';
$repaired=luxureat_page_controls_from_template($source,$native);
check(str_contains($repaired,'<form>')&&str_contains($repaired,'Current <em>native</em> prose')&&!str_contains($repaired,'Old source prose')&&str_contains($repaired,'custom-native')&&str_contains($repaired,'/uploads/current.webp')&&str_contains($repaired,'/uploads/custom.webp'),'Restore only missing controls; preserve native copy, attributes and manual media');
check(luxureat_page_controls_from_template($source,$repaired)===$repaired,'Existing native forms never overwritten');
check(luxureat_page_controls_from_template($source,'')==='','Empty body never receives old UI or content');
$filter='<strong data-caviar-count>53</strong><div class="lux-product-filter-list"><button data-caviar-filter-group="category" data-caviar-filter="all">Current native label</button></div>';
$filter_source='<strong data-caviar-count>59</strong><button data-caviar-filter-group="category" data-caviar-filter="packaging">Packaging</button>';
$next=luxureat_page_controls_from_template($filter_source,$filter);
check(str_contains($next,'>59</strong>')&&str_contains($next,'Current native label')&&str_contains($next,'>Packaging</button>')&&luxureat_page_controls_from_template($filter_source,$next)===$next,'Restore missing category and initial count without replacing current labels');
echo "PASS missing page controls preserve native business copy/media/attributes, existing forms, intentional empty body and custom filter labels.\n";
