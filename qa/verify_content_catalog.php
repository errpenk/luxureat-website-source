<?php
class WP_REST_Response {
    public $headers = array();
    function __construct(public $data, public $status = 200) {}
    function header($name, $value) { $this->headers[$name] = $value; }
}
function luxureat_product_data($lang) { return array('products'=>(object) array($lang.'-product'=>array('title'=>'Current product'))); }
function luxureat_event_data($lang) { return array('events'=>array(array('id'=>'event', $lang=>array('title'=>'Current event')))); }
function luxureat_story_data($lang) { return array('articles'=>(object) array($lang.'-story'=>array('title'=>'Current story'))); }
function luxureat_recipe_data($lang) { return array('articles'=>(object) array($lang.'-recipe'=>array('title'=>'Current recipe'))); }
$source = file_get_contents(__DIR__ . '/../scripts/templates/content-runtime.php');
preg_match('/function luxureat_content_catalog\(\$request\) \{.*?\n\}/s', $source, $match);
if (!$match) throw new RuntimeException('Missing native home catalog integration.');
eval($match[0]);
foreach (array('zh', 'en') as $lang) foreach (array('products', 'journal', 'events') as $kind) {
    $r = luxureat_content_catalog(array('lang'=>$lang, 'kind'=>$kind));
    if ($r->status !== 200 || $r->headers['Cache-Control'] !== 'no-store') throw new RuntimeException('Native catalog must be fresh.');
    $expected = $kind === 'products' ? luxureat_product_data($lang) : ($kind === 'events' ? luxureat_event_data($lang) : array('articles'=>(object) array_merge((array) luxureat_story_data($lang)['articles'], (array) luxureat_recipe_data($lang)['articles'])));
    if (json_encode($r->data) !== json_encode($expected)) throw new RuntimeException('Catalog kind or language mismatch.');
}
foreach (array(array('lang'=>'other', 'kind'=>'products'), array('lang'=>'en', 'kind'=>'unknown')) as $request) {
    $r = luxureat_content_catalog($request);
    if ($r->status !== 404 || $r->headers['Cache-Control'] !== 'no-store' || array_intersect(array('products', 'articles', 'events'), array_keys($r->data)) !== array()) throw new RuntimeException('Invalid catalog identity must fail closed.');
}
echo "PASS home catalog dispatch: exact native data, per-language association, combined story/recipe metadata, strict identities and no-store.\n";
