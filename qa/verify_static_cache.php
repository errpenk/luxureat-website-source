<?php
define('ABSPATH', sys_get_temp_dir() . '/lux-cache-' . bin2hex(random_bytes(6)));
define('WP_CONTENT_DIR', ABSPATH . '/wp-content');
function wp_get_upload_dir() {
    return array('basedir'=>WP_CONTENT_DIR . '/uploads', 'baseurl'=>'https://example.test/wp-content/uploads');
}
function add_action($name,$callback){$GLOBALS['hooks'][$name]=$callback;}
require __DIR__ . '/../theme/media-cache.php';
$file = luxureat_media_cache_file();
mkdir(dirname($file),0755,true);
function check($ok){if (!$ok) throw new RuntimeException('Cache scope or ownership failure');}
luxureat_install_media_headers();
check(file_get_contents($file)===luxureat_public_media_headers());
check(str_contains(file_get_contents($file), '/uploads/[0-9]{4}/[0-9]{2}/'));
$hooks['switch_theme']();
check(!file_exists($file));
file_put_contents($file,'Existing host rules');
luxureat_install_media_headers();
$hooks['switch_theme']();
check(file_get_contents($file)==='Existing host rules');
unlink($file);
rmdir(dirname($file));rmdir(WP_CONTENT_DIR);rmdir(ABSPATH);
echo "PASS upload cache rules are scoped, reversible and leave existing host files intact.\n";
