<?php
// Test attribute decisions through the WordPress tag-processor API; WordPress owns HTML parsing.
class WP_HTML_Tag_Processor {
    private $images;
    private $index = -1;
    function __construct($content) { $this->images = json_decode($content, true); }
    function next_tag($tag = null) { return isset($this->images[++$this->index]); }
    function get_tag() { return $this->images[$this->index]['_tag'] ?? 'IMG'; }
    function get_attribute($name) { return $this->images[$this->index][$name] ?? null; }
    function set_attribute($name, $value) { $this->images[$this->index][$name] = $value; }
    function remove_attribute($name) { unset($this->images[$this->index][$name]); }
    function get_updated_html() { return json_encode($this->images); }
}
$source = file_get_contents(__DIR__ . '/../theme/page-migration.php');
preg_match('/function luxureat_page_image_sizes\(\$content\) \{.*?\n\}/s', $source, $match);
if (!$match) throw new RuntimeException('Image size integration is missing.');
eval($match[0]);
$php = file_get_contents(__DIR__ . '/../theme/functions.php');
preg_match('/function luxureat_native_image_attributes\(\$src, \$attachment_id = 0\) \{.*?\n\}/s', $php, $native);
eval($native[0]);
preg_match('/function luxureat_cms_responsive_images\(\$content\) \{.*?\n\}/s', $php, $responsive);
eval($responsive[0]);
function luxureat_origin_upload_images($s) { return $s; }
function home_url($path) { return 'https://example.test' . $path; }
function attachment_url_to_postid($url) { return $url === 'https://example.test/wp-content/uploads/large.webp' ? 7 : 0; }
function wp_get_attachment_metadata($id) { return array('width'=>2000, 'height'=>1000); }
function wp_get_attachment_image_srcset($id, $size, $meta) { return 'https://example.test/wp-content/uploads/large-768.webp 768w, https://example.test/wp-content/uploads/large.webp 2000w'; }
function get_post_meta($id, $key, $single) { return 'Media alt'; }
function wp_get_attachment_image_url($id, $size) { return 'https://example.test/wp-content/uploads/large-768.webp'; }
function wp_json_encode($value, $flags = 0) { return json_encode($value, $flags); }

function get_template_directory_uri() { return 'https://example.test/theme'; }
function get_template_directory() { return dirname(__DIR__); }
$images = array(
    array('src' => 'https://example.test/assets/media/new-arrivals/feature-olive-oil.webp?v=1', 'loading' => 'eager', 'fetchpriority' => 'high', 'srcset' => 'small.webp 720w, full.webp 2000w', 'sizes' => '100vw', 'alt' => 'Original copy'),
    array('src' => 'logo.webp', 'loading' => 'eager', 'srcset' => 'logo.webp 64w', 'sizes' => '64px'),
    array('src' => 'thumb.webp', 'loading' => 'lazy', 'srcset' => 'thumb.webp 720w', 'sizes' => '120px'),
    array('src' => 'plain.webp', 'loading' => 'lazy'),
    array('src' => 'https://example.test/wp-content/uploads/current.webp', 'srcset' => 'https://example.test/wp-content/uploads/mobile.webp?v=current 420w, https://example.test/wp-content/uploads/current.webp 1600w', 'sizes'=>'100vw', 'loading'=>'lazy'),
);
$images[] = array('src'=>'https://example.test/wp-content/uploads/large.webp?v=current', 'alt'=>'Keep custom alt');
$images[] = array('src'=>'https://example.test/wp-content/uploads/large.webp', 'sizes'=>'100px', 'loading'=>'lazy');
$images[] = array('data-lux-bg'=>'https://example.test/wp-content/uploads/large.webp');
$images[] = array('data-lux-home-bg'=>'https://example.test/wp-content/uploads/large.webp', 'data-lux-home-bg-mobile'=>'https://example.test/wp-content/uploads/authored.webp');
$result = json_decode(luxureat_page_image_sizes(json_encode($images)), true);
if ($result[0]['loading'] !== 'lazy' || isset($result[0]['fetchpriority']) || $result[0]['sizes'] !== 'auto, 100vw' || $result[0]['alt'] !== 'Original copy' || $result[0]['srcset'] !== $images[0]['srcset']) throw new RuntimeException('Offscreen feature must defer without losing content or candidates.');
if ($result[1] !== $images[1] || $result[2]['sizes'] !== 'auto, 120px' || $result[3] !== $images[3]) throw new RuntimeException('Eager logo, fallback widths and non-responsive images must remain intact.');
if ($result[4]['src'] !== $images[4]['src'] || $result[4]['srcset'] !== $images[4]['srcset'] || $result[4]['sizes'] !== 'auto, 100vw') throw new RuntimeException('Native attachment candidates and versions must survive without source-file lookup.');
if ($result[5]['src'] !== $images[5]['src'] || $result[5]['alt'] !== 'Keep custom alt' || $result[5]['width'] !== 2000 || $result[5]['loading'] !== 'lazy' || !str_contains($result[5]['srcset'], '768w') || !str_starts_with($result[5]['sizes'], 'auto, ')) throw new RuntimeException('Native pages must receive WordPress responsive candidates without changing their source URL, version or authored alt.');
if ($result[6]['sizes'] !== 'auto, 100px') throw new RuntimeException('Authored portrait widths must survive responsive candidate generation instead of downloading a full page image.');
if ($result[7]['data-lux-bg-mobile'] !== wp_get_attachment_image_url(7, 'medium_large') || $result[8]['data-lux-home-bg-mobile'] !== $images[8]['data-lux-home-bg-mobile']) throw new RuntimeException('Native backgrounds need small WP candidates without replacing authored mobile art direction.');
if (luxureat_page_image_sizes(json_encode($result)) !== json_encode($result)) throw new RuntimeException('Auto sizes must not be duplicated.');
$backgrounds = array(
    array('style' => 'background-image:url("https://example.test/wp-content/uploads/large.webp");opacity:.6'),
    array('style' => "color:white;background-image:url('https://example.test/wp-content/uploads/large.webp');transform:scale(1.05)"),
    array('style' => 'background-image:linear-gradient(black,transparent),url("https://example.test/wp-content/uploads/large.webp")'),
);
$converted = luxureat_cms_responsive_images(json_encode($backgrounds));
if (!str_starts_with($converted, '<style>@media(max-width:767px)')) throw new RuntimeException('The first background needs a mobile candidate before paint.');
$rows = json_decode(preg_replace('~^<style>.*?</style>~s', '', $converted), true);
if ($rows[0]['style'] !== $backgrounds[0]['style'] || empty($rows[0]['data-lux-responsive-bg'])) throw new RuntimeException('Keep the first background eager and preserve styling.');
if ($rows[1]['data-lux-bg'] !== 'https://example.test/wp-content/uploads/large.webp' || !str_contains($rows[1]['style'], 'color:white') || !str_contains($rows[1]['style'], 'transform:scale(1.05)') || str_contains($rows[1]['style'], 'background-image')) throw new RuntimeException('Defer only offscreen native background URLs, preserving visual properties.');
if (empty($rows[1]['data-lux-bg-srcset']) || $rows[1]['data-lux-bg-ratio'] !== 2 || $rows[2] !== $backgrounds[2]) throw new RuntimeException('Use native background candidates, retaining complex authored layers.');
if (luxureat_cms_responsive_images(json_encode($rows)) !== json_encode($rows)) throw new RuntimeException('Repeated image filters cannot add another background style or change the source.');
echo "Card image sizing and offscreen feature priority passed.\n";

$videos = array(
    array('data-lux-autoplay'=>'', 'poster'=>'https://example.test/wp-content/uploads/large.webp'),
    array('data-lux-autoplay'=>'', 'class'=>'lux-hero-video', 'poster'=>'https://example.test/wp-content/uploads/large.webp'),
    array('controls'=>true, 'poster'=>'https://example.test/wp-content/uploads/large.webp'),
    array('data-lux-autoplay'=>'', 'poster'=>'https://external.test/own-poster.webp'),
);
$deferred = json_decode(luxureat_cms_responsive_images(json_encode($videos)), true);
if (isset($deferred[0]['poster']) || $deferred[0]['data-lux-poster'] !== $videos[0]['poster'] || empty($deferred[0]['data-lux-poster-srcset']) || empty($deferred[0]['data-lux-poster-mobile'])) throw new RuntimeException('Managed offscreen video posters need deferred current WP candidates.');
if ($deferred[1] !== $videos[1] || $deferred[2] !== $videos[2]) throw new RuntimeException('Keep hero and manually controlled video posters immediate.');
if (isset($deferred[3]['poster']) || $deferred[3]['data-lux-poster'] !== $videos[3]['poster'] || isset($deferred[3]['data-lux-poster-srcset'])) throw new RuntimeException('Unregistered video keeps its own poster without invented candidates.');
if (luxureat_cms_responsive_images(json_encode($deferred)) !== json_encode($deferred)) throw new RuntimeException('Repeated filters cannot change deferred poster selections.');
echo "PASS own-video posters deferred responsively, hero/manual player preserved and idempotent output.\n";

preg_match('/function luxureat_first_view_image_preload\(\$content, \$product = false\) \{.*?\n\}/s', $php, $preload);
eval($preload[0]);
function esc_url($value) { return htmlspecialchars($value, ENT_QUOTES); }
function esc_attr($value) { return htmlspecialchars($value, ENT_QUOTES); }
$hero = array('_tag'=>'IMG', 'src'=>'https://example.test/current.webp', 'srcset'=>'phone.webp 300w, current.webp 1200w', 'sizes'=>'100vw', 'loading'=>'eager');
$hint = luxureat_first_view_image_preload(json_encode(array($hero)));
if (!str_contains($hint, 'imagesrcset="phone.webp 300w, current.webp 1200w"') || !str_contains($hint, 'imagesizes="100vw"') || substr_count($hint, '<link') !== 1) throw new RuntimeException('Preload the same responsive hero candidates before scripts.');
$video = array('_tag'=>'VIDEO', 'class'=>'lux-hero-video', 'poster'=>'https://example.test/current-frame.webp');
if (!str_contains(luxureat_first_view_image_preload(json_encode(array($video, $hero))), $video['poster'])) throw new RuntimeException('Preload a hero video own frame, not a product image.');
foreach (array(array(), array(array_merge($hero, array('loading'=>'lazy'))), array(array('_tag'=>'PICTURE'), $hero)) as $input) if (luxureat_first_view_image_preload(json_encode($input)) !== '') throw new RuntimeException('Empty, offscreen and art-directed pictures must not preload a wrong source.');
echo "PASS first-view responsive media hint, own hero poster, empty and art-directed isolation.\n";

$thumb = array('loading'=>'lazy', 'src'=>'https://example.test/thumb.webp');
$main = $hero + array('data-product-main-image'=>'');
if (luxureat_first_view_image_preload(json_encode(array($thumb, $main)), true) !== $hint) throw new RuntimeException('Product cover hint must skip thumbnails and retain responsive candidates.');
foreach (array(array(), array($thumb, $hero), array(array('_tag'=>'PICTURE'), $main)) as $input) {
    if (luxureat_first_view_image_preload(json_encode($input), true) !== '') throw new RuntimeException('Do not guess a product image for missing or art-directed media.');
}
echo "PASS main product image selection and thumbnail exclusion.\n";

$background_hint = luxureat_first_view_image_preload(json_encode($rows));
if (substr_count($background_hint, 'as="image"') !== 2 ||
    !str_contains($background_hint, 'media="(max-width:767px)" href="https://example.test/wp-content/uploads/large-768.webp"') ||
    !str_contains($background_hint, 'media="not all and (max-width:767px)" href="https://example.test/wp-content/uploads/large.webp"')) throw new RuntimeException('Preload the CSS-selected background candidate, once per viewport.');
if (luxureat_first_view_image_preload(json_encode(array($rows[1]))) !== '') throw new RuntimeException('Keep deferred backgrounds out of the head.');
$GLOBALS['luxureat_inline_blog'] = true;
$blog_hint = luxureat_first_view_image_preload(json_encode($rows));
unset($GLOBALS['luxureat_inline_blog']);
if (substr_count($blog_hint, 'fetchpriority="auto"') !== 2 ||
    str_replace('fetchpriority="auto"', 'fetchpriority="high"', $blog_hint) !== $background_hint) throw new RuntimeException('Blog backgrounds keep the same candidates at normal priority.');
echo "PASS responsive first background, with no deferred image hint.\n";

function luxureat_product_phone_hero($id, $url) { return 'https://example.test/derived.webp'; }
$GLOBALS['luxureat_product_listing'] = true;
$product_bg = luxureat_cms_responsive_images(json_encode($backgrounds));
list($style, $data) = explode('</style>', $product_bg);
$hint = luxureat_first_view_image_preload($data);
if (!str_contains($style, 'derived.webp') || !str_contains($style, '.lux-hero-backup ') || !str_contains($style, 'large-768.webp') ||
    substr_count($hint, ' data-lux-product-hero') !== 1 || !str_contains($hint, 'media="(max-width:767px)" href="https://example.test/derived.webp"') ||
    !str_contains($hint, 'media="not all and (max-width:767px)" href="https://example.test/wp-content/uploads/large.webp"'))
    throw new RuntimeException('Use one responsive phone preload with failover and preserve desktop.');
unset($GLOBALS['luxureat_product_listing']);

preg_match('/function luxureat_page_image_hint\(\) \{.*?\n\}/s', $php, $hint_function);
eval($hint_function[0]);
$phone_source = array('_tag'=>'SOURCE', 'media'=>'(max-width: 440px)', 'srcset'=>'https://example.test/phone.webp');
$GLOBALS['luxureat_font_view'] = json_encode(array($video, $phone_source, $hero));
ob_start();
luxureat_page_image_hint();
luxureat_page_image_hint();
$hints = ob_get_clean();
if (substr_count($hints, '<link') !== 1 || str_contains($hints, 'phone.webp') || !str_contains($hints, $video['poster'])) throw new RuntimeException('Hint the visible hero once without racing a below-fold poster.');
echo "PASS hero-only hint and deduplication.\n";

$known = 'https://example.test/wp-content/uploads/original.webp';
if (luxureat_native_image_attributes($known) || luxureat_native_image_attributes($known, 7)['id'] !== 7) throw new RuntimeException('Validated IDs must bypass failed URL lookups.');

define('ABSPATH', __DIR__);
require_once __DIR__ . '/../theme/image-cdn.php';
function is_admin() { return false; }
function wp_get_upload_dir() {
    return array('baseurl'=>rtrim(LUXUREAT_IMAGE_ORIGIN, '/'), 'basedir'=>$GLOBALS['fixture_uploads']);
}
$fixture_uploads = sys_get_temp_dir() . '/luxureat-cdn-' . bin2hex(random_bytes(6));
$folder = $fixture_uploads . '/2025/03';
mkdir($folder, 0700, true);
try {
    $base = LUXUREAT_IMAGE_ORIGIN . '2025/03/';
    $set = $base . 'mock-300.jpg 300w, ' . $base . 'mock.webp 768w';
    $file = $folder . '/mock.webp';
    touch($file, 1700000000);
    if (luxureat_image_candidates($set) !== $set) throw new RuntimeException('Missing source must keep the original set.');
    touch($folder . '/mock-300.jpg', 1700000001);
    $fixture = array('src'=>$base . 'mock.webp', 'srcset'=>$set, 'sizes'=>'50vw', 'loading'=>'eager');
    $view = luxureat_cdn_images(json_encode(array($fixture), JSON_UNESCAPED_SLASHES));
    $image = json_decode($view, true)[0];
    $expected = $base . 'mock-300.jpg?v=1700000001 300w, ' .
        $base . 'mock.webp?v=1700000000 768w';
    if ($image !== array_merge($fixture, array('srcset'=>$expected)) || !str_contains(luxureat_first_view_image_preload($view), $expected))
        throw new RuntimeException('The hint and image must share versioned responsive candidates and a native src.');
    foreach (array($expected, $base.'mock.webp?x=1 300w', $base.'../mock.webp 768w', $base.'mock.pdf 300w',
                   $set.', https://example.test/other.jpg 800w', 'data:image/png;base64,xyz 1x') as $untouched) {
        if (luxureat_image_candidates($untouched) !== $untouched) throw new RuntimeException('Unsupported set changed.');
    }
    touch($file, 1700000002);
    clearstatcache();
    if (!str_contains(luxureat_image_candidates($set), 'mock.webp?v=1700000002')) throw new RuntimeException('Replacement media must get a new URL.');
    $_GET['luxureat_migration_preview'] = 1;
    if (luxureat_image_candidates($set) !== $set) throw new RuntimeException('Preview should remain local.');
    unset($_GET['luxureat_migration_preview']);
} finally {
    unlink($file);
    unlink($folder . '/mock-300.jpg');
    rmdir($folder);
    rmdir(dirname($folder));
    rmdir($fixture_uploads);
}
echo "PASS WordPress rendition selection, source version changes and original image preservation.\n";
