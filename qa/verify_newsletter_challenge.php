<?php
define('MINUTE_IN_SECONDS',60);
class WP_Error { function __construct(...$args) {} }
class JsonReply extends Exception { function __construct(public $success,public $data,public $status=200){} }
$sent=0;$transients=[];$nonce_serial=1;$no_cache=0;
function wp_mail(...$args){throw new RuntimeException('Real mail must never be called by this check');}
function luxureat_static_mailpoet_subscribe($email){$GLOBALS['sent']++;return'confirmation_sent';}
function sanitize_text_field($v){return$v;}function sanitize_email($v){return filter_var($v,FILTER_SANITIZE_EMAIL);}
function is_email($v){return(bool)filter_var($v,FILTER_VALIDATE_EMAIL);}function is_wp_error($v){return$v instanceof WP_Error;}
function wp_unslash($v){return$v;}function wp_salt($v){return'local-fixture-key';}
function wp_generate_password(...$args){return bin2hex(random_bytes(8));}
function wp_create_nonce($v){return'fresh-'.$GLOBALS['nonce_serial'];}
function wp_verify_nonce($v,$action){return$v==='fresh-'.$GLOBALS['nonce_serial'];}
function nocache_headers(){$GLOBALS['no_cache']++;}
function get_transient($key){return$GLOBALS['transients'][$key]??false;}
function set_transient($key,$value,...$args){$GLOBALS['transients'][$key]=$value;}
function wp_send_json_success($data){throw new JsonReply(true,$data);}
function wp_send_json_error($data,$status){throw new JsonReply(false,$data,$status);}
function check($ok,$message){if(!$ok)throw new RuntimeException($message);}
$source=file_get_contents(__DIR__.'/../theme/functions.php');
foreach(['luxureat_static_bot_challenge','luxureat_static_verify_bot_challenge','luxureat_static_newsletter_challenge_ajax','luxureat_static_newsletter_ajax']as$name){
    preg_match('/function '.preg_quote($name,'/').'\(.*?\n\}/s',$source,$match);check(isset($match[0]),$name.' exists');eval($match[0]);
}
function reply($fn){try{$fn();}catch(JsonReply $reply){return$reply;}throw new RuntimeException('Expected JSON reply');}
function form($token,$nonce,$email='reader@example.test'){
    $proof_nonce=bin2hex(random_bytes(16));
    for($proof=0;substr(hash('sha256',$token.':'.$proof_nonce.':'.$proof),0,3)!=='000';$proof++){}
    $_POST=['bot_challenge'=>$token,'bot_nonce'=>$proof_nonce,'bot_proof'=>(string)$proof,'nonce'=>$nonce,'email'=>$email];
}
$payload=(time()-901).'.fixture';$old=$payload.'.'.hash_hmac('sha256',$payload,wp_salt('nonce'));$initial_nonce=wp_create_nonce('luxureat_newsletter');
form($old,$initial_nonce);check(reply('luxureat_static_newsletter_ajax')->status===403&&$sent===0,'Expired proof fails before any subscription call');
$_POST=[];$challenge=reply('luxureat_static_newsletter_challenge_ajax');
check($challenge->success&&$sent===0&&$no_cache===1,'Refreshing security data sends no mail and is not cacheable');
form($challenge->data['botChallenge'],$challenge->data['nonce']);
$valid=reply('luxureat_static_newsletter_ajax');check($valid->success&&$sent===1,'Fresh credentials succeed through the local subscription stub');
check(reply('luxureat_static_newsletter_ajax')->status===403&&$sent===1,'Proof replay remains blocked');
form($challenge->data['botChallenge'],$challenge->data['nonce']);
check(reply('luxureat_static_newsletter_ajax')->status===429&&$sent===1,'Email rate limiting remains in place');
form($challenge->data['botChallenge'],$challenge->data['nonce'],'invalid');
check(reply('luxureat_static_newsletter_ajax')->status===400&&$sent===1,'Invalid email never reaches subscription');
form($challenge->data['botChallenge'],$challenge->data['nonce'],'second@example.test');$_POST['company']='honeypot';
check(reply('luxureat_static_newsletter_ajax')->status===403&&$sent===1,'Honeypot remains active');
$nonce_serial=2; // Simulate entering a later WordPress nonce window.
$next=reply('luxureat_static_newsletter_challenge_ajax');check($next->data['nonce']!==$challenge->data['nonce']&&$next->data['botChallenge']!==$challenge->data['botChallenge'],'Refresh returns credentials for the current time window');
check(str_contains($source,"wp_ajax_nopriv_luxureat_newsletter_challenge")&&str_contains($source,"wp_ajax_luxureat_newsletter_challenge"),'Guests and signed-in visitors can refresh');
echo "PASS expired/fresh credentials, read-only no-cache refresh, nonce renewal, proof replay, honeypot, invalid email and rate limiting; subscription is a local stub, no mail sent.\n";
