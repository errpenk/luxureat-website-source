<?php
define('ABSPATH', __DIR__);
function add_action(...$args) {}
function add_filter($name, $callback, ...$args) { $GLOBALS['migration_test_filters'][$name][] = $callback; }
function get_template_directory_uri() { return 'https://example.test/theme'; }
function esc_url($value) { return $value; }
function luxureat_static_url($route, $suffix = '') { return 'https://example.test/' . $route . '/' . $suffix; }
class WP_Error { public $code; function __construct($code, $message) { $this->code = $code; } }
function get_posts($args) { return isset($GLOBALS['migration_test_page']) ? array($GLOBALS['migration_test_page']) : array(); }
function get_post_meta($id, $key, $single) { return 'zh'; }
function get_option($key, $default = false) { return $key === 'luxureat_migration_enabled' ? ($GLOBALS['enabled'] ?? array('zh')) : $default; }
function luxureat_static_current_path() { return 'zh'; }
function luxureat_static_aliases() { return array(); }
function absint($value) { return abs((int) $value); }
function current_user_can(...$args) { return $GLOBALS['preview_admin'] ?? false; }
function status_header($value) { $GLOBALS['http_status'] = $value; }
function nocache_headers() { $GLOBALS['nocache'] = true; }
function do_blocks($value) { return $value; }
function sanitize_text_field($value) { return trim(strip_tags($value)); }
function wp_unslash($value) { return $value; }
function wp_verify_nonce($value, $action) { return $value === 'valid'; }
class WP_HTML_Tag_Processor { function __construct(private $html) {} function next_tag($name) { return false; } function get_updated_html() { return $this->html; } }
require __DIR__ . '/../.deploy/luxureat-static/page-migration.php';
function check($condition, $message) { if (!$condition) throw new RuntimeException($message); }
$manifest = json_decode(file_get_contents(__DIR__ . '/../.deploy/luxureat-static/migration-pages.json'), true);
check(count($manifest) === 28, 'All 26 main pages and two existing bilingual collection pages must participate.');
foreach ($manifest as $route => $item) {
    $source = file_get_contents(__DIR__ . '/../.deploy/luxureat-static/' . $item['file']);
    $content = luxureat_migration_extract($source);
    check(is_string($content), $route . ': the real template must import successfully.');
    check(strpos($content, '<?') === false, $route . ': imported content must contain no executable PHP.');
    $rendered = luxureat_migration_replace($source, $content);
    check(explode('<!-- lux:header:end -->', $rendered)[0] === explode('<!-- lux:header:end -->', $source)[0], $route . ': head and navigation must remain byte-identical.');
    check(explode('<!-- lux:footer:start -->', $rendered)[1] === explode('<!-- lux:footer:start -->', $source)[1], $route . ': footer and scripts must remain byte-identical.');
    check(substr_count($content, '<main') === substr_count(explode('<!-- lux:footer:start -->', explode('<!-- lux:header:end -->', $source)[1])[0], '<main'), $route . ': all original main elements must be retained.');
}
check(luxureat_migration_extract('<!-- lux:header:end --><?php evil(); ?><!-- lux:footer:start -->') instanceof WP_Error, 'Unsupported PHP must fail closed.');
check(luxureat_migration_extract('<div>No boundaries</div>') instanceof WP_Error, 'Missing boundaries must fail closed.');
check(luxureat_migration_replace('before<!-- lux:header:end -->old<!-- lux:footer:start -->after', '$1 \\ literal') === 'before<!-- lux:header:end -->$1 \\ literal<!-- lux:footer:start -->after', 'Replacement must preserve literal dollar signs and backslashes.');
$theme_shop = '<!-- lux:header:end --><a class="lux-core-shop" aria-label="Shop"><svg><path d="M0 0"/></svg></a><!-- lux:footer:start -->';
$cms_shop = '<a class="lux-core-shop" aria-label="Shop"></a>';
check(strpos(luxureat_migration_replace($theme_shop, $cms_shop), '<svg>') === false, 'Runtime must not replace native markup from historical templates.');
$theme_video = '<!-- lux:header:end --><video poster="hero.webp"><source data-src="hero.mp4" type="video/mp4"></video><!-- lux:footer:start -->';
$cms_video = '<video poster="hero.webp"></video>';
check(strpos(luxureat_migration_replace($theme_video, $cms_video), '<source data-src="hero.mp4"') === false, 'Empty native video sources must not fall back to historical media.');
$render = $GLOBALS['migration_test_filters']['template_include'][0];
function rendered_page($render) {
    $GLOBALS['http_status']=200;
    ob_start(); $render('original.php');
    echo '<!-- lux:header:end -->Forbidden historical body<!-- lux:footer:start -->';
    ob_end_flush(); return ob_get_clean();
}
foreach (array('draft', 'private', 'pending') as $status) {
    $GLOBALS['migration_test_page'] = (object) array('ID' => 7, 'post_status' => $status, 'post_password'=>'', 'post_content' => 'Forbidden non-public content');
    $_GET = array('luxureat_migration_preview' => 7, '_wpnonce' => 'invalid');
    $result=rendered_page($render);
    check($GLOBALS['http_status']===404 && !str_contains($result,'Forbidden') && str_contains($result,'role="status"'), 'Non-public page must fail explicitly without historical fallback: '.$status);
}
$GLOBALS['migration_test_page']->post_status='publish';
$GLOBALS['migration_test_page']->post_password='protected';
check(!str_contains(rendered_page($render),'Forbidden') && $GLOBALS['http_status']===404,'Protected page must remain private');
$GLOBALS['migration_test_page']->post_password='';
$GLOBALS['migration_test_page']->post_content='';
$_GET=array();
check(rendered_page($render)==='<!-- lux:header:end --><!-- lux:footer:start -->','Intentional empty page body stays empty');
$GLOBALS['migration_test_page']->post_content='Current native body';
$GLOBALS['enabled']=array();
check(!str_contains(rendered_page($render),'Current native body') && $GLOBALS['http_status']===404,'Disabled page must not use native or old theme body');
$GLOBALS['enabled']=array('zh');
$GLOBALS['migration_test_page']->post_status='private';
$_GET=array('luxureat_migration_preview'=>7,'_wpnonce'=>'valid');
check(!str_contains(rendered_page($render),'Current native body') && $GLOBALS['http_status']===404,'A preview nonce without edit capability never grants access');
$GLOBALS['preview_admin']=true;
$_GET=array('luxureat_migration_preview'=>7,'_wpnonce'=>'invalid');
check(!str_contains(rendered_page($render),'Current native body') && $GLOBALS['http_status']===404,'Edit capability without a valid preview nonce never exposes private content');
$_GET=array('luxureat_migration_preview'=>7,'_wpnonce'=>'valid');
check(str_contains(rendered_page($render),'Current native body') && defined('DONOTCACHEPAGE') && $GLOBALS['nocache'],'Only authorized signed preview may show non-public native body');
unset($GLOBALS['migration_test_page']); $_GET=array();
check(!str_contains(rendered_page($render),'Forbidden') && $GLOBALS['http_status']===404,'Missing native page must not reveal historical body');
echo "Migration checks passed for all28 pages; literal native content, empty bodies, public-state/password/disabled/missing failures and authorized uncached preview.\n";
