<?php
define('ABSPATH', __DIR__);
$hooks = array();
function add_action($name, $callback, ...$args) { $GLOBALS['hooks'][] = $name; }
function add_filter($name, $callback, ...$args) { $GLOBALS['hooks'][] = $name; }
function get_post($id) { return $GLOBALS['posts'][$id] ?? null; }
function get_post_meta($id, $key, $single) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function current_user_can(...$args) { return true; }
function get_gmt_from_date($date) { return $date; }
function wp_update_post($data, $error) { $post = $GLOBALS['posts'][$data['ID']]; foreach ($data as $key => $value) if ($key !== 'edit_date') $post->$key = $value; return $post->ID; }
function is_wp_error($result) { return false; }
function get_option($key, $default) { return $GLOBALS['options'][$key] ?? $default; }
function add_option($key, $value, ...$args) { if (isset($GLOBALS['options'][$key])) return false; $GLOBALS['options'][$key] = $value; return true; }
function delete_option($key) { unset($GLOBALS['options'][$key]); }
function update_option($key, $value, ...$args) { $GLOBALS['options'][$key] = $value; }
function luxureat_static_url($path, $suffix = '') { return 'https://example.test/' . $path . '/' . $suffix; }
function is_singular(...$args) { return true; }
function is_preview() { return $GLOBALS['preview'] ?? false; }
function get_queried_object() { return $GLOBALS['queried'] ?? null; }
require __DIR__ . '/../.deploy/luxureat-static/public-content.php';
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }
$rows = luxureat_public_content_manifest();
check(count(array_unique(array_column($rows, 'wp_id'))) === 154, 'Unique production ID allowlist');
check(count(array_filter($rows, fn($row) => $row['lang'] === 'zh')) === 77, '77 records per language');
foreach ($rows as $row) {
    $id = (int) $row['wp_id'];
    $GLOBALS['posts'][$id] = (object) array('ID' => $id, 'post_type' => 'post', 'post_status' => 'draft', 'post_password' => '', 'post_date' => '2026-12-07 11:52:12', 'post_date_gmt' => '0000-00-00 00:00:00', 'post_title' => 'Existing title', 'post_content' => 'Existing body');
    $GLOBALS['meta'][$id] = array('_luxureat_seed_version' => '20261207');
    foreach (array('kind', 'source_id', 'lang', 'route') as $key) $GLOBALS['meta'][$id]['_luxureat_' . $key] = $row[$key];
}
$unrelated = (object) array('ID' => 99999, 'post_type' => 'post', 'post_status' => 'draft');
$GLOBALS['posts'][99999] = $unrelated;
$first = (int) $rows[0]['wp_id'];
$GLOBALS['posts'][$first]->post_status = 'private';
try { luxureat_public_content_batch(); throw new LogicException('Private record accepted'); }
catch (RuntimeException $error) { check(strpos($error->getMessage(), 'conflict') !== false, 'Fail closed before any writes'); }
$GLOBALS['posts'][$first]->post_status = 'draft';
$GLOBALS['meta'][$first]['_luxureat_source_id'] = 'mismatched-id';
check(luxureat_public_content_post($rows[0]) === null, 'Stable identity required');
$GLOBALS['meta'][$first]['_luxureat_source_id'] = $rows[0]['source_id'];
$count = 0;
do { $log = luxureat_public_content_batch(); check(count($log) <= 10, 'Bounded batch'); $count += count($log); } while ($log);
check($count === 154 && luxureat_public_content_batch() === array(), 'Publish exact allowlist once');
foreach ($rows as $row) {
    $post = get_post((int) $row['wp_id']);
    check($post->post_status === 'publish' && $post->post_date === '2026-12-07 11:52:12' && $post->post_content === 'Existing body' && $post->post_title === 'Existing title', 'Preserve dates and text');
    $GLOBALS['queried'] = $post;
    check(luxureat_public_content_canonical('old') === luxureat_public_content_url($row, false), 'Canonical original route without fragment');
}
check($unrelated->post_status === 'draft', 'Original drafts excluded');
$GLOBALS['preview'] = true;
check(luxureat_public_content_canonical('preview-url') === 'preview-url', 'Preview retained');
check($hooks === array('template_redirect', 'wpseo_canonical', 'wpseo_opengraph_url', 'pre_get_posts', 'admin_menu', 'admin_post_luxureat_preserve_public'), 'No publication on page load, cron, deployment or admin initialization');
echo "PASS exact 154 identities/77 per language; bounded idempotent publication; original drafts/text/dates preserved; conflicts fail closed; original canonical routes.\n";
