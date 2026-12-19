<?php
// Isolated in-memory database and mail double. Never boot WordPress or a transport.
define('ABSPATH', __DIR__ . '/');
function ensure($ok, $what) { if (!$ok) throw new RuntimeException($what); }
class Reply extends Exception {}
class InquiryDb {
    public $db, $prefix = 'test_', $last_error = '', $fault = '';
    function __construct() { $this->db = new PDO('sqlite::memory:'); }
    function get_charset_collate() { return ''; }
    function query($sql) {
        $sql = preg_replace('/,\s*KEY created_ref \(created_gmt,ref\)/', '', $sql);
        return $this->db->exec($sql);
    }
    function get_var($sql) { return $this->db->query($sql)->fetchColumn(); }
    function prepare($sql, $value) {
        return str_replace(array('%s','%d'), array($this->db->quote((string)$value), (int)$value), $sql);
    }
    function get_results($sql) { return $this->db->query($sql)->fetchAll(PDO::FETCH_OBJ); }
    function insert($table, $values) {
        if ($this->fault === 'insert') return false;
        $query = $this->db->prepare("INSERT INTO $table (" . implode(',',array_keys($values)) . ') VALUES (' . implode(',',array_fill(0,count($values),'?')) . ')');
        $query->execute(array_values($values));
        return $query->rowCount();
    }
    function update($table, $values, $where) {
        if ($this->fault === 'update') throw new RuntimeException('fixture');
        $query = $this->db->prepare("UPDATE $table SET " . implode('=?,', array_keys($values)) . '=? WHERE ref=?');
        $query->execute(array_merge(array_values($values), array($where['ref'])));
        return $query->rowCount();
    }
}
$wpdb = new InquiryDb();
$options = array('admin_email'=>'team@example.invalid');
$admin = false; $role = 'editor'; $mail = array(); $mode = true; $blocked = false;
function get_option($k,$d=false){return $GLOBALS['options'][$k]??$d;}
function update_option($k,$v,...$args){$GLOBALS['options'][$k]=$v;}
function add_option($k,$v,...$args){$GLOBALS['options'][$k]??=$v;}
function current_user_can($cap){return $cap==='manage_options' && $GLOBALS['admin'];}
function wp_get_current_user(){return (object)array('roles'=>array($GLOBALS['role']));}
function get_current_user_id(){return 42;}
function add_action($name,$callback){$GLOBALS['hooks'][$name]=$callback;}
function wp_json_encode($v){return json_encode($v);}
function sanitize_key($v){return strtolower($v);}
function sanitize_email($v){return trim($v);}
function wp_unslash($v){return $v;}
function sanitize_text_field($v){return trim(strip_tags($v));}
function sanitize_textarea_field($v){return trim(strip_tags($v));}
function wp_verify_nonce($s,$k){return $s==='dummy' && $k==='luxureat_contact';}
function is_email($s){return filter_var($s,FILTER_VALIDATE_EMAIL);}
function wp_salt($k){return 'fixture';}
function get_transient($k){return $GLOBALS['blocked'];}
function set_transient($k,$v,$t){ensure($t===30,'throttle');}
function wp_send_json_success($v){throw new Reply('success',200);}
function wp_send_json_error($v,$code){throw new Reply('error',$code);}
function wp_die($err,...$opts){throw new Reply('blocked',403);}
function check_admin_referer($action){if(($_POST['_wpnonce']??'')!==$action)wp_die('blocked');}
function wp_safe_redirect($url){throw new Reply('redirect',302);}
function wp_nonce_field($action){}
function absint($value){return abs((int)$value);}
function esc_attr($value){return htmlspecialchars($value,ENT_QUOTES);}
function esc_html($value){return esc_attr($value);}
function esc_url($value){return esc_attr($value);}
function admin_url($url){return '/wp-admin/'.$url;}
function selected($current,$value,$echo){return $current===$value?'selected':'';}
function get_date_from_gmt($value){return $value;}
function add_query_arg($key,$value,$url){return $url.'&'.$key.'='.$value;}
function wp_mail($to,$subject,$body,$headers){
    global $wpdb,$mode,$mail;
    ensure($to==='team@example.invalid','recipient unchanged');
    if($wpdb->fault!=='insert'){
        ensure(preg_match('/^\[(LX-[A-F0-9]{16})\] /',$subject,$m),'subject reference');
        ensure(row($m[1])->transport==='unknown','saved before mail handoff');
    }
    $mail[]=compact('subject','headers','body');
    if($mode==='throw') throw new RuntimeException('timeout');
    return $mode;
}
require __DIR__.'/../theme/inquiry-log.php';
$src=file_get_contents(__DIR__.'/../theme/functions.php');
ensure(strpos($src,"'/inquiry-log.php'")!==false,'integrated');
preg_match('/function luxureat_static_contact_ajax\(\) \{.*?\n\}/s',$src,$match);
eval($match[0]);
function response($func){
    try { $func(); } catch(Reply $r){return $r->getCode();}
    throw new RuntimeException('expected reply');
}
function row($ref){
    global $wpdb;
    return $wpdb->get_results($wpdb->prepare("SELECT * FROM test_luxureat_inquiries WHERE ref=%s",$ref))[0];
}
function archive_count(){return (int)$GLOBALS['wpdb']->get_var('SELECT COUNT(*) FROM test_luxureat_inquiries');}
function form($lang,$quote,$phone,$extra=array()){
    $_POST=array_merge(array('lang'=>$lang,'form_context'=>$quote?'b2b_quote':'',
        'name'=>'Fixture & Co','company'=>'Example','email'=>$phone?'':'client@example.invalid',
        'phone'=>$phone?'demo-contact':'','nonce'=>'dummy','product_industry'=>'Sample SKU',
        'estimated_quantity'=>'42','delivery_market'=>'Test place','target_date'=>'2027-01-21',
        'message'=>"Example & notes\nLine 2",'utm_source'=>'do-not-store',
        'inquiry_type'=>$lang==='zh'?'产品与采购咨询':'Product & Purchasing Enquiries'),$extra);
    return response('luxureat_static_contact_ajax');
}
function view_log($ref='',$page=1){
    $_GET=array('ref'=>$ref,'paged'=>$page);
    ob_start();luxureat_inquiry_admin();return ob_get_clean();
}
function latest_ref(){
    $item=end($GLOBALS['mail']);
    return substr($item['subject'],1,19);
}
ensure(!isset($hooks['admin_post_nopriv_luxureat_inquiry_review']),'no public route');
foreach(array(array('nonce'=>'bad'),array('website'=>'bot'),array('name'=>''),array('email'=>''),array('email'=>'bad'),array('product_industry'=>''),array('inquiry_type'=>'bad')) as $bad){
    ensure(form('zh',true,false,$bad)>=400,'reject invalid fields');
}
$blocked=true;ensure(form('en',false,true)===429,'rate limited');$blocked=false;
ensure(!$mail && !get_option('luxureat_inquiry_schema'),'no archive or mail on rejection');
$admin=true;$role='administrator';
ensure(strpos(view_log(),'暂无匹配')!==false,'empty table setup');
foreach(array('zh','en') as $lang)foreach(array(true,false) as $quote)foreach(array(true,false) as $phone){
    ensure(form($lang,$quote,$phone)===200,'valid');
    $ref=latest_ref();$r=row($ref);
    ensure($r->receipt==='unverified' && $r->transport==='accepted','never infer delivery');
    ensure($r->lang===$lang && $r->form_kind===($quote?'quote':'contact'),'classification');
    ensure(strpos($r->payload,'Fixture')===false,'ciphertext only');
    $f=luxureat_inquiry_fields($r,luxureat_inquiry_key());
    ensure($f['message']===$_POST['message'] && $f['recipient']===$options['admin_email'] && $f['product_industry']==='Sample SKU','recovery');
    ensure(!isset($f['utm_source']) && !isset($f['nonce']),'allowlist');
    ensure(isset($f['estimated_quantity'])===$quote,'quote fields');
    ensure((bool)end($mail)['headers']===!$phone,'reply header');
}
ensure(archive_count()===8 && count($mail)===8,'one archive per valid request');
ensure(luxureat_inquiry_fields($r,random_bytes(32))===false,'wrong key fails closed');
ensure(strpos(view_log(),'Fixture')===false && strpos(view_log($ref),'Fixture &amp; Co')!==false,'private detail and escaping');
$mode=false;ensure(form('en',true,false)===500 && row(latest_ref())->transport==='failed','refused mail recorded');
$failed=latest_ref();
$mode='throw';ensure(form('zh',false,true)===500 && row(latest_ref())->transport==='unknown','exception uncertain');
$mode=true;$wpdb->fault='update';ensure(form('zh',true,true)===200 && row(latest_ref())->transport==='unknown','metadata write failure');
$wpdb->fault='insert';ensure(form('en',false,false)===200 && archive_count()===11 && get_option('luxureat_inquiry_last_error'),'storage fault preserves original route');
$wpdb->fault='';ensure(count($mail)===12,'no retry');
$_SERVER['REQUEST_METHOD']='POST';
$_POST=array('ref'=>$ref,'receipt'=>'received','_wpnonce'=>'bad');
ensure(response('luxureat_inquiry_review')===403,'receipt nonce');
$_POST['_wpnonce']='luxureat-inquiry-'.$ref;
foreach(array(array(false,'administrator'),array(true,'editor'),array(false,'subscriber')) as list($admin,$role)){
    ensure(response('luxureat_inquiry_admin')===403 && response('luxureat_inquiry_review')===403,'view and review denied');
    ensure(!luxureat_inquiry_fields($r,luxureat_inquiry_key()),'private payload');
}
$admin=true;$role='administrator';
ensure(row($ref)->receipt==='unverified','no unauthorized change');
ensure(response('luxureat_inquiry_review')===302 && row($ref)->receipt==='received' && row($ref)->checked_by==42,'confirmed manually');
ensure(row($failed)->receipt==='unverified','independent status');
$_POST['receipt']='bounced';
ensure(response('luxureat_inquiry_review')===302 && row($ref)->receipt==='bounced' && row($ref)->transport==='accepted','later bounce');
ensure(count($mail)===12,'review never sends');
for($i=0;$i<18;$i++)luxureat_inquiry_save(false,false,array('name'=>'Fixture'));
ensure(archive_count()===29 && strpos(view_log(),'下一页')!==false && strpos(view_log('',2),'上一页')!==false,'pagination');
ensure(strpos(view_log($failed),'Sample SKU')!==false,'failed inquiry recoverable');
$markers=array('inquiry_source'=>'wechat','inquiry_product'=>'test-item','cta_location'=>'product_dialog','product_sku'=>'EX-1','product_format'=>'30 g');
$_POST=$markers;
ensure(luxureat_inquiry_attribution(true)===array(),'no consent');
foreach(array('necessary','analytics') as $choice){
    $_COOKIE['luxureat_cookie_consent']=json_encode(array('value'=>$choice,'expires'=>(time()+($choice==='analytics'?-5:60))*1000));
    ensure(luxureat_inquiry_attribution(true)===array(),'necessary or expired consent');
}
$_COOKIE['luxureat_cookie_consent']=json_encode(array('value'=>'analytics','expires'=>(time()+60)*1000));
ensure(count(luxureat_inquiry_attribution(false))===3,'no quoted SKU on plain contact');
$_POST['inquiry_product']='private@example.invalid';$_POST['product_format']='not a size';$_POST['product_sku']=array('bad');
ensure(count(luxureat_inquiry_attribution(true))===2,'reject arbitrary strings and arrays');
$_POST['inquiry_source']='https://example.test/private';
ensure(luxureat_inquiry_attribution(true)===array(),'reject free text channels');
ensure(form('zh',true,false,$markers)===200,'attributed lead');
$attributed=latest_ref();
$fields=luxureat_inquiry_fields(row($attributed),luxureat_inquiry_key());
foreach($markers as $key=>$expected)ensure($fields[$key]===$expected,'recover '.$key);
ensure(strpos(view_log($attributed),'微信链接')!==false && strpos(view_log($attributed),'test-item')!==false,'attribution visible to admin');
ensure(strpos(end($mail)['body'],'test-item')===false && strpos(end($mail)['body'],'wechat')===false,'attribution not mailed');
ensure(strpos(row($attributed)->payload,'test-item')===false,'attribution encrypted');
foreach (array(
    array('zh','海外品牌进入中国','Ingresso di un marchio nel mercato cinese'),
    array('zh','从中国采购与出口','Approvvigionamento in Cina per esportazione'),
    array('en','Bringing a brand to China','Ingresso di un marchio nel mercato cinese'),
    array('en','Sourcing from China for export','Approvvigionamento in Cina per esportazione'),
) as [$lang,$choice,$label]) {
    ensure(form($lang,false,false,array('inquiry_type'=>$choice))===400,'quote category not on contact form');
    ensure(form($lang,true,false,array('inquiry_type'=>$choice))===200,'quote category accepted');
    $entry=luxureat_inquiry_fields(row(latest_ref()),luxureat_inquiry_key());
    ensure($entry['inquiry_type']===$choice && $entry['recipient']===$options['admin_email'],'store category and preserve original destination');
    ensure(strpos(end($mail)['subject'],$label)!==false,'translated subject for quote');
}
echo "PASS inquiry archive, local SQLite and stub transport, both forms, authorization, privacy, failure recovery, manual receipt and bounce, no real mail.\n";
