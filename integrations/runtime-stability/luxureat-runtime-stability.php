<?php
/**
 * Plugin Name: LuxurEat Runtime Stability
 * Description: Stage Git theme deployments before switching files and keep legacy traffic schema updates compatible.
 * Version: 1.0.1
 */
defined('ABSPATH') || exit;

// This plugin stays outside the theme so requests wait before loading theme PHP.
$GLOBALS['luxureat_runtime_lock'] = @fopen(WP_CONTENT_DIR . '/.luxureat-runtime.lock', 'c');
if (is_resource($GLOBALS['luxureat_runtime_lock'])) {
    flock($GLOBALS['luxureat_runtime_lock'], LOCK_SH);
    clearstatcache(true);
}

function luxureat_runtime_stage_theme($options) {
    $active = untrailingslashit(get_template_directory());
    if (($options['hook_extra']['type'] ?? '') !== 'theme'
        || ($options['hook_extra']['action'] ?? '') !== 'install'
        || untrailingslashit($options['destination'] ?? '') !== $active
        || basename($active) !== 'luxureat-wordpress-theme') return $options;

    $stage = WP_CONTENT_DIR . '/upgrade/luxureat-theme-' . wp_generate_uuid4();
    register_shutdown_function(function () use ($stage) {
        global $wp_filesystem;
        if (is_dir($stage) && ($wp_filesystem->method ?? '') === 'direct') $wp_filesystem->delete($stage, true);
    });
    $GLOBALS['luxureat_runtime_stage'] = array('active' => $active, 'stage' => $stage);
    $options['hook_extra']['luxureat_runtime_stage'] = $stage;
    $options['destination'] = $stage;
    $options['clear_destination'] = false;
    $options['abort_if_destination_exists'] = true;
    return $options;
}
add_filter('upgrader_package_options', 'luxureat_runtime_stage_theme', PHP_INT_MAX);

function luxureat_runtime_check_staging($response, $extra) {
    global $wp_filesystem;
    if (empty($extra['luxureat_runtime_stage'])) return $response;
    if (!is_resource($GLOBALS['luxureat_runtime_lock']) || ($wp_filesystem->method ?? '') !== 'direct') {
        return new WP_Error('luxureat_deploy_filesystem', 'Safe theme deployment requires a writable request lock and the direct filesystem. The live theme was not changed.');
    }
    return $response;
}
add_filter('upgrader_pre_install', 'luxureat_runtime_check_staging', PHP_INT_MAX, 2);

function luxureat_runtime_switch_theme($result, $extra) {
    global $wp_filesystem;
    $paths = $GLOBALS['luxureat_runtime_stage'] ?? null;
    if (!$paths || ($extra['luxureat_runtime_stage'] ?? '') !== $paths['stage']) return $result;
    $active = $paths['active'];
    $stage = $paths['stage'];
    if (is_wp_error($result)) return $result;
    if (untrailingslashit($result['destination'] ?? '') !== $stage) {
        return new WP_Error('luxureat_deploy_destination', 'The staged theme destination did not match. The live theme was not changed.');
    }
    foreach (array('style.css', 'functions.php', 'routes.php', 'index.php', 'content-runtime.php') as $file) {
        if (!is_readable($stage . '/' . $file)) {
            return new WP_Error('luxureat_deploy_incomplete', 'The staged theme is incomplete. The live theme was not changed.');
        }
    }
    if (is_link($active) || stat($stage)['dev'] !== stat($active)['dev']) {
        return new WP_Error('luxureat_deploy_device', 'Theme directories must be on the same local filesystem. The live theme was not changed.');
    }

    $lock = $GLOBALS['luxureat_runtime_lock'];
    flock($lock, LOCK_UN);
    $deadline = microtime(true) + 10;
    while (!flock($lock, LOCK_EX | LOCK_NB)) {
        if (microtime(true) >= $deadline) {
            flock($lock, LOCK_SH);
            return new WP_Error('luxureat_deploy_busy', 'Existing requests are still running. Retry deployment; the live theme was not changed.');
        }
        usleep(50000);
    }
    $backup = $stage . '-previous';
    // Recover the old directory even if PHP exits between the two renames.
    register_shutdown_function(function () use ($active, $backup) {
        clearstatcache(true);
        if (!is_dir($active) && is_dir($backup)) rename($backup, $active);
    });
    try {
        if (!@rename($active, $backup)) {
            return new WP_Error('luxureat_deploy_backup', 'Unable to move the live theme. It was not changed.');
        }
        if (!@rename($stage, $active)) {
            $restored = rename($backup, $active);
            return new WP_Error('luxureat_deploy_switch', $restored ? 'Unable to switch themes. The previous theme was restored.' : 'Unable to restore the previous theme; the backup was retained.');
        }
        clearstatcache(true);
        if (function_exists('wp_opcache_invalidate_directory')) wp_opcache_invalidate_directory($active);
    } finally {
        flock($lock, LOCK_SH);
    }
    $wp_filesystem->delete($backup, true);
    foreach (array('destination', 'local_destination', 'remote_destination') as $key) $result[$key] = trailingslashit($active);
    $result['destination_name'] = basename($active);
    update_option('luxureat_runtime_last_deploy', gmdate('c'), false);
    return $result;
}
add_filter('upgrader_install_package_result', 'luxureat_runtime_switch_theme', PHP_INT_MAX, 2);

function luxureat_runtime_legacy_traffic_ddl($sql) {
    global $wpdb;
    // MariaDB 5.5 rejects online-DDL flags; retain the plugin's bounded lock wait.
    if (strpos($sql, 'ALTER TABLE ' . $wpdb->prefix . 'baiduseo_liuliang ') !== 0
        || version_compare($wpdb->db_version(), '5.6.6', '>=')) return $sql;
    return preg_replace('/, ALGORITHM=INPLACE, LOCK=NONE$/D', '', $sql);
}
add_filter('query', 'luxureat_runtime_legacy_traffic_ddl');

add_filter('debug_information', function ($info) {
    $info['luxureat-runtime-stability'] = array(
        'label' => 'LuxurEat Runtime Stability',
        'fields' => array(
            'lock' => array('label' => 'Request lock', 'value' => is_resource($GLOBALS['luxureat_runtime_lock']) ? 'Ready' : 'Unavailable'),
            'deploy' => array('label' => 'Last staged theme switch (UTC)', 'value' => get_option('luxureat_runtime_last_deploy') ?: 'Not deployed yet'),
            'traffic' => array('label' => 'Visitor statistics', 'value' => empty(get_option('baiduseo_liuliang')['open']) ? 'Disabled' : 'Enabled'),
        ),
    );
    return $info;
});
