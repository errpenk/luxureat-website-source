<?php
define('ABSPATH', __DIR__);
$posts=[];$meta=[];$allow=true;
class WP_Error {function __construct(...$args){}}
function current_user_can(...$args){return $GLOBALS['allow'];}
function add_action(...$args){}
function get_post($id){return $GLOBALS['posts'][$id]??null;}
function get_post_meta($id,$key,...$args){return $GLOBALS['meta'][$id][$key]??'';}
function get_post_mime_type($id){return $GLOBALS['mime']??'image/png';}
function wp_strip_all_tags($v){return strip_tags($v);}
function wp_json_encode($v,$flags=0){return json_encode($v,$flags);}
function check($ok,$msg){if(!$ok)throw new RuntimeException($msg);}
require __DIR__.'/../theme/media-review.php';
$posts[1]=(object)['post_type'=>'attachment'];$meta[1]['_wp_attachment_image_alt']='';
$posts[2]=(object)['post_type'=>'post','post_status'=>'publish','post_password'=>'','post_content'=>'<p>Original</p>'];
$data=['gallery'=>['https://example.test/photo.png'],'galleryAlts'=>['Original'],'showcaseMedia'=>[['src'=>'https://example.test/detail.png','ratio'=>1]],'custom'=>['keep'=>true]];
$meta[2]=['_luxureat_kind'=>'product','_luxureat_product_data'=>json_encode($data)];
$input=['version'=>1,'media'=>[['id'=>1,'alt'=>'产品包装正面','expectedAlt'=>'']],'posts'=>[['id'=>2,'content'=>'<p>New</p>','expectedHash'=>hash('sha256',$posts[2]->post_content)]],'products'=>[['id'=>2,'alts'=>['gallery'=>['产品包装正面'],'showcaseMedia'=>['产品细节']],'expectedHash'=>hash('sha256',$meta[2]['_luxureat_product_data'])]]];
$plan=luxureat_media_review_plan($input);
check(is_array($plan)&&array_map('count',$plan)===['media'=>1,'posts'=>1,'products'=>1],'Valid edits are planned');
$next=json_decode($plan['products'][0]['raw'],true);check($next['custom']===$data['custom']&&$next['gallery']===$data['gallery']&&$next['showcaseMedia'][0]['ratio']===1,'Only ALT fields change');
check($posts[2]->post_content==='<p>Original</p>'&&$meta[1]['_wp_attachment_image_alt']==='','Preflight never mutates WordPress');
function rejected($input,$message){check(luxureat_media_review_plan($input) instanceof WP_Error,$message);}
$allow=false;rejected($input,'Capability required');$allow=true;
foreach(['media','posts','products']as$kind){$bad=$input;$bad[$kind][]=$bad[$kind][0];rejected($bad,'Duplicate IDs rejected');}
foreach(['','English','<b>中文</b>']as$alt){$bad=$input;$bad['media'][0]['alt']=$alt;rejected($bad,'Chinese plain text required');}
$bad=$input;$bad['media'][0]['expectedAlt']='stale';rejected($bad,'Concurrent ALT protected');
$bad=$input;$bad['posts'][0]['expectedHash']='stale';rejected($bad,'Concurrent body protected');
$bad=$input;$bad['products'][0]['expectedHash']='stale';rejected($bad,'Concurrent product metadata protected');
foreach(['draft','private']as$status){$posts[2]->post_status=$status;rejected($input,'Unpublished content rejected');}$posts[2]->post_status='publish';
$posts[2]->post_password='secret';rejected($input,'Password protected content rejected');$posts[2]->post_password='';
$mime='application/pdf';rejected($input,'Non-image media rejected');$mime='image/png';
$bad=$input;$bad['products'][0]['alts']=['custom'=>['中文']];rejected($bad,'Arbitrary product fields rejected');
$bad=$input;$bad['products'][0]['alts']=['gallery'=>[99=>'中文']];rejected($bad,'Missing image index rejected');
$bad=$input;$bad['products'][0]['alts']=['showcaseMedia'=>['<b>中文</b>']];rejected($bad,'Product ALT HTML rejected');
$meta[1]['_wp_attachment_image_alt']='产品包装正面';$posts[2]->post_content='<p>New</p>';$meta[2]['_luxureat_product_data']=$plan['products'][0]['raw'];
check(array_map('count',luxureat_media_review_plan($input))===['media'=>0,'posts'=>0,'products'=>0],'Interrupted batches can be retried idempotently');
echo "PASS authorized media review: validation, conflicts, publication, exact ALT-only metadata and idempotent retry.\n";
