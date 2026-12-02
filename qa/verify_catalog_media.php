<?php
// Exercise duplicate uploads, attachment ownership, and path validation without WordPress.
define('ABSPATH', sys_get_temp_dir() . '/lux-catalog-test/');
$root = ABSPATH; @mkdir($root . 'assets/media/test', 0777, true); @mkdir($root . 'wp-admin/includes', 0777, true);
file_put_contents($root . 'wp-admin/includes/image.php', '<?php');
file_put_contents($root . 'assets/media/test/a.webp', 'fixture image');
$attachments = array(); $metadata = array(); $uploads = 0;
class WP_Error { public function __construct(...$args) {} }
function add_action(...$args) {} function add_filter(...$args) {}
function is_wp_error($value) { return $value instanceof WP_Error; }
function get_template_directory() { global $root; return rtrim($root, '/'); }
function get_posts($query) { global $attachments, $metadata; return array_values(array_filter($attachments, function($post) use($query, $metadata) { return isset($query['meta_key']) && ($metadata[$post->ID][$query['meta_key']] ?? null) === $query['meta_value']; })); }
function get_attached_file($id) { global $attachments; return $attachments[$id]->file; }
function wp_upload_bits($name, $unused, $bytes) { global $root, $uploads; $uploads++; file_put_contents($root . $name, $bytes); return array('file' => $root . $name, 'error' => false); }
function wp_check_filetype($file) { return array('type' => 'image/webp'); }
function wp_insert_attachment($data, $file, $parent, $error) { global $attachments; $id=count($attachments)+1; $attachments[$id]=(object)array('ID'=>$id,'post_parent'=>$parent,'file'=>$file); return $id; }
function wp_update_post($data) { global $attachments; $attachments[$data['ID']]->post_parent=$data['post_parent']; }
function update_post_meta($id,$key,$value) { global $metadata; $metadata[$id][$key]=$value; }
function get_post_meta($id,$key,$single) { global $metadata; return $metadata[$id][$key] ?? ''; }
function wp_generate_attachment_metadata(...$args) { return array(); } function wp_update_attachment_metadata(...$args) {}
require __DIR__ . '/../scripts/templates/catalog-sync.php';
function check($condition, $message) { if (!$condition) throw new Exception($message); }
check(is_wp_error(luxureat_catalog_attachment('../outside.webp', 10, 'Test')), 'Reject traversal');
check(is_wp_error(luxureat_catalog_attachment('media/test/missing.webp', 10, 'Test')), 'Reject missing file');
$first=luxureat_catalog_attachment('media/test/a.webp',10,'Test');
$second=luxureat_catalog_attachment('media/test/a.webp',11,'Test');
check($first===$second && $uploads===1, 'Shared source must upload exactly once');
check($attachments[$first]->post_parent===10, 'Preserve existing attachment parent');
check($metadata[$first]['_luxureat_used_by']===array(10,11), 'Track both shared-product owners');
$attachments[$first]->post_parent=0;
luxureat_catalog_attachment('media/test/a.webp',12,'Test');
check($attachments[$first]->post_parent===12, 'Attach orphaned matching media');
echo "Catalog media deduplication, ownership and path validation passed.\n";
