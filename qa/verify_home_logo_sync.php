<?php
$pages = array('zh' => (object) array('ID' => 1, 'post_content' => '<p>Keep this custom copy</p><img src="/assets/media/brand/tin-caviar-logo-transparent.svg">'), 'en' => (object) array('ID' => 2, 'post_content' => '<p>English custom copy</p><img src="/assets/media/brand/tin-caviar-logo-transparent.svg">'));
$options = array(); $writes = 0;
function get_option($key) { return $GLOBALS['options'][$key] ?? false; }
function update_option($key, $value, ...$rest) { $GLOBALS['options'][$key] = $value; }
function luxureat_migration_pages() { return $GLOBALS['pages']; }
function wp_slash($value) { return $value; }
function is_wp_error($value) { return false; }
function wp_update_post($value, $error) { foreach ($GLOBALS['pages'] as $page) if ($page->ID === $value['ID']) $page->post_content = $value['post_content']; $GLOBALS['writes']++; return $value['ID']; }
function luxureat_migration_purge($route) {}
$source = file_get_contents(__DIR__ . '/../scripts/templates/page-migration.php');
$function = explode("add_action('admin_init', 'luxureat_migration_refresh_tincaviar_logo');", explode('function luxureat_migration_refresh_tincaviar_logo()', $source)[1])[0];
eval('function luxureat_migration_refresh_tincaviar_logo()' . $function);
luxureat_migration_refresh_tincaviar_logo();
foreach ($pages as $page) if (strpos($page->post_content, 'custom copy') === false || strpos($page->post_content, 'tin-caviar-logo.png') === false || strpos($page->post_content, 'transparent.svg') !== false) throw new Exception('Homepage content or logo was not preserved correctly.');
luxureat_migration_refresh_tincaviar_logo();
if ($writes !== 2) throw new Exception('Logo migration must be idempotent.');
echo "Both WordPress homepage logos update once; custom copy is preserved.\n";
