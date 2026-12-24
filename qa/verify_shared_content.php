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
class WP_HTML_Tag_Processor {
    private $doc, $current, $index = 0;
    function __construct($html) {
        $this->doc = new DOMDocument();
        $this->doc->loadHTML($html, LIBXML_NONET);
    }
    function next_tag($name) {
        $this->current = $this->doc->getElementsByTagName(strtolower($name))->item($this->index++);
        return $this->current !== null;
    }
    function get_attribute($name) { return $this->current->getAttribute($name); }
    function set_attribute($name, $value) { $this->current->setAttribute($name, $value); }
    function get_updated_html() { return $this->doc->saveHTML($this->doc->getElementsByTagName('body')->item(0)->firstChild); }
}
function luxureat_native_image_attributes($src) {
    check($src === 'logo.png', 'Only look up the footer logo variants');
    return array('srcset'=>'small.png 300w, logo.png 900w');
}
class WP_REST_Response {
    public $data, $status, $headers = array();
    function __construct($data, $status = 200) { $this->data = $data; $this->status = $status; }
    function header($name, $value) { $this->headers[$name] = $value; }
}
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
require __DIR__ . '/../theme/shared-content.php';
check(in_array('seasonal-welcome', luxureat_shared_roles(), true) && in_array('purchase-guide', luxureat_shared_roles(), true) && count(luxureat_shared_roles()) === 16, 'All shared positions including seasonal welcome');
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
$posts = array($post);
$post->post_content = '<div><a href="/example"><img alt="First" src="one.svg" loading="eager" fetchpriority="high"></a><img src="two.svg" srcset="tiny.svg 32w" sizes="32px"></div>';
foreach (array('zh', 'en') as $lang) {
    $post->lang = $lang;
    foreach (array('newsletter', 'footer-social', 'footer-contact', 'footer-bottom') as $role) {
        $post->role = $role;
        $html = luxureat_shared_html($role, $lang);
        foreach (array('loading="lazy"', 'fetchpriority="low"', 'decoding="async"') as $hint) check(substr_count($html, $hint) === 2, 'Defer all footer icons');
        check(str_contains($html, 'href="/example"') && str_contains($html, 'alt="First" src="one.svg"') && str_contains($html, 'src="two.svg" srcset="tiny.svg 32w" sizes="32px"'), 'Preserve footer links, labels and image candidates');
    }
    foreach (array('header-logo', 'seasonal-welcome') as $role) {
        $post->role = $role;
        check(luxureat_shared_html($role, $lang) === $post->post_content, 'Keep first-view images unchanged');
    }
}
$post->role = 'footer-brand';
$post->post_content = '<div><img src="logo.png"></div>';
$html = luxureat_shared_html('footer-brand', 'en');
check(str_contains($html, 'srcset="small.png 300w, logo.png 900w"') && str_contains($html, 'sizes="auto, 112px"') && str_contains($html, 'loading="lazy"'), 'Keep the responsive footer logo');
echo "PASS 32 native shared identities, exact copy/media hashes, public/language/password isolation, empty body, strict no-store REST and no historical fallback.\n";
