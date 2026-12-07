<?php
define('ABSPATH', __DIR__);
$hooks = array();
function add_action($name, $callback) { $GLOBALS['hooks'][] = $name; }
function get_post_stati() { return array_combine(array('publish', 'draft', 'private', 'trash'), array('publish', 'draft', 'private', 'trash')); }
function get_posts($args) { $GLOBALS['query'] = $args; return array(); }
function get_template_directory() { return __DIR__ . '/../.deploy/luxureat-static'; }
function wp_get_original_image_path($id) { return $GLOBALS['original']; }
require __DIR__ . '/../.deploy/luxureat-static/content-seed.php';
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
$manifest = luxureat_seed_manifest();
$identities = array();
foreach ($manifest['records'] as $record) {
    $key = $record['kind'] . ':' . $record['id'] . ':' . $record['lang'];
    check(!isset($identities[$key]), 'Duplicate identity'); $identities[$key] = true;
    luxureat_seed_matches($record);
    check(count($GLOBALS['query']['meta_query']) === 3 && in_array('trash', $GLOBALS['query']['post_status'], true), 'Match kind, stable ID and language, including non-public/trash records');
    foreach ($record['media'] as $name) check(isset($manifest['assets'][$name]), 'Unmapped source media');
    check(strpos(json_encode($record), 'file:') === false, 'Build-host paths must never enter WordPress');
}
foreach ($manifest['assets'] as $name => $asset) check(hash_file('sha256', get_template_directory() . '/assets/' . $name) === $asset['sha256'], 'Original checksum mismatch');
$GLOBALS['original'] = tempnam(sys_get_temp_dir(), 'lux-seed-test-');
try {
    file_put_contents($GLOBALS['original'], 'correct original');
    $asset = array('sha256' => hash('sha256', 'correct original'));
    $index = array($asset['sha256'] => array(7)); $remaining = 0; $log = array();
    check(luxureat_seed_attachment('media/photo.webp', $asset, $index, $remaining, $log) === 7, 'Reuse identical original');
    file_put_contents($GLOBALS['original'], 'same filename, different bytes');
    check(luxureat_seed_attachment('media/photo.webp', $asset, $index, $remaining, $log) === 0, 'Reject stale hash index and mismatched original');
    $remaining = 1;
    try { luxureat_seed_attachment('media/../../screenshot.png', $asset, $index, $remaining, $log); throw new LogicException('Traversal accepted'); }
    catch (RuntimeException $error) { check(strpos($error->getMessage(), 'Missing or changed') !== false, 'Reject path traversal'); }
} finally { unlink($GLOBALS['original']); }
check(luxureat_seed_replace(array('nested' => array('__LUX_MEDIA__media/photo.webp', '$1 \\ literal')), array('__LUX_MEDIA__media/photo.webp' => 'https://example.test/original.webp')) === array('nested' => array('https://example.test/original.webp', '$1 \\ literal')), 'Preserve nested structure and literal text');
check($hooks === array('admin_menu', 'admin_post_luxureat_blog_presentation', 'admin_post_luxureat_gallery_presentation', 'admin_post_luxureat_news_presentation', 'admin_post_luxureat_product_media', 'admin_post_luxureat_product_originals', 'admin_post_luxureat_content_seed'), 'No automatic imports on page loads, admin initialization or cron');
$presentation = json_decode(file_get_contents(get_template_directory() . '/blog-presentation-manifest.json'), true);
check(count($presentation) === 144, 'All bilingual blog presentation records');
foreach ($presentation as $row) {
    check(!array_intersect(array_keys($row['data']), array('title', 'intro', 'image', 'opening', 'sections', 'cmsHtml')), 'Presentation must not duplicate authoritative WordPress text/media/body');
    check($row['lang'] === substr($row['id'], 0, 2) && $row['data']['sourceOrder'] >= 0, 'Presentation language and source order');
}
echo count($manifest['records']) . " manifest identities verified; hash matching, path containment, nested media and explicit-only migration passed.\n";

$news = json_decode(file_get_contents(get_template_directory() . '/news-presentation-manifest.json'), true);
check(count($news) === 34, 'All bilingual news presentation records');
$separate = 0;
foreach ($news as $row) {
    check(!array_intersect(array_keys($row['data']), array('title', 'intro', 'image', 'opening', 'sections', 'cmsHtml')), 'News metadata must not replace original WP content');
    if (isset($row['data']['displayIntro'])) $separate++;
}
check($separate === 6, 'Only existing separate public intro uses are retained');

$paths = luxureat_seed_product_media_paths(array('image' => 'file:///build/assets/media/photo.webp', 'nested' => array('https://example.test/wp-content/themes/theme/assets/documents/book.pdf#page=2'), 'manual' => 'https://example.test/uploads/current.webp'), array('media/photo.webp' => array(), 'documents/book.pdf' => array()));
check($paths === array('file:///build/assets/media/photo.webp' => array('path' => 'media/photo.webp', 'suffix' => ''), 'https://example.test/wp-content/themes/theme/assets/documents/book.pdf#page=2' => array('path' => 'documents/book.pdf', 'suffix' => '#page=2')), 'Product media paths preserve exact roles and URL fragments; uploaded/manual URLs untouched');
foreach (array('file:///build/assets/media/unknown.webp', 'file:///build/assets/media/../private.webp', '../assets/media/photo.webp') as $bad) {
    try { luxureat_seed_product_media_paths(array('image' => $bad), array('media/photo.webp' => array())); throw new LogicException('Unreviewed path accepted'); }
    catch (RuntimeException $error) { check(strpos($error->getMessage(), 'Unreviewed') !== false, 'Unknown or relative media must stop for review'); }
}
