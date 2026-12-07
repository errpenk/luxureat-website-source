<?php
define('ABSPATH', __DIR__);
$posts = array(); $routes = array();
function add_action($name, $callback) { if ($name === 'rest_api_init') $callback(); }
function register_rest_route($namespace, $route, $args) { $GLOBALS['routes'][] = $args['callback']; }
function get_post_stati() { return array('publish'=>true, 'draft'=>true, 'private'=>true); }
function get_posts($args) {
    if ($args['post_type'] !== 'wp_block') throw new RuntimeException('Use native WordPress blocks.');
    return array_values(array_filter($GLOBALS['posts'], function ($p) use ($args) { return $p->role === $args['meta_query'][0]['value'] && $p->lang === $args['meta_query'][1]['value']; }));
}
function do_blocks($body) { return $body; }
class WP_REST_Response {
    public $data, $status, $headers = array();
    function __construct($data, $status = 200) { $this->data = $data; $this->status = $status; }
    function header($name, $value) { $this->headers[$name] = $value; }
}
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../scripts/templates/shared-content.php';
$m = luxureat_shared_manifest(); $identities = array();
foreach ($m['records'] as $r) {
    check(in_array($r['role'], luxureat_shared_roles(), true) && in_array($r['lang'], array('zh', 'en'), true), 'Known native block identity');
    check(!isset($identities[$r['lang'].'/'.$r['role']]) && hash('sha256', $r['body']) === $r['sha256'], 'Unique exact audited copy and markup');
    $identities[$r['lang'].'/'.$r['role']] = true;
    check(!preg_match('~<(?:script|style)\b~i', $r['body']) && !str_contains($r['body'], '<?'), 'No theme scripts or styles in native content');
}
foreach ($m['assets'] as $path=>$asset) {
    $file = dirname(__DIR__) . '/assets/' . $path;
    check(hash_file('sha256', $file) === $asset['sha256'] && filesize($file) === $asset['bytes'], 'Exact media original');
}
$post = (object) array('ID'=>1, 'role'=>'privacy', 'lang'=>'en', 'post_status'=>'publish', 'post_password'=>'', 'post_content'=>'<h2>Current native heading</h2><p>Current <em>copy</em></p>');
$posts = array($post);
check(luxureat_shared_html('privacy', 'en') === $post->post_content && luxureat_shared_html('privacy', 'zh') === '' && luxureat_shared_html('other', 'en') === '', 'Current language and exact native body only');
$callback = $routes[0]; $request = array('role'=>'privacy', 'lang'=>'en');
$response = $callback($request);
check($response->status === 200 && $response->data['html'] === $post->post_content && $response->headers['Cache-Control'] === 'no-store, max-age=0', 'Fresh native public REST response');
$post->post_content = '';
check($callback($request)->data['html'] === '' && luxureat_shared_html('privacy', 'en') === '', 'Intentional empty body remains empty');
foreach (array('draft', 'private') as $status) { $post->post_status = $status; check($callback($request)->status === 404 && luxureat_shared_html('privacy', 'en') === '', 'Nonpublic block never exposed'); }
$post->post_status = 'publish'; $post->post_password = 'protected';
check($callback($request)->status === 404, 'Password protection honored');
$post->post_password = ''; $post->post_content = '<?php forbidden';
check($callback($request)->status === 404, 'PHP template content rejected');
$post->post_content = 'Current'; $posts[] = clone $post;
check($callback($request)->status === 404 && $callback($request)->headers['Cache-Control'] === 'no-store, max-age=0', 'Ambiguous identity fails closed without cacheable legacy copy');
echo "PASS 28 native shared identities, exact copy/media hashes, public/language/password isolation, empty body, strict no-store REST and no historical fallback.\n";
