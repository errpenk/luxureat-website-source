<?php
defined('ABSPATH') || exit;

// A deferred URL inherits its loader's query string. Keep that entire group
// on one version, including CSS and QR code loaded by the deferred scripts.
function luxureat_asset_version($path) {
    static $versions = array();
    if (isset($versions[$path])) return $versions[$path];
    $group = array(
        'assets/js/core.js', 'assets/js/engagement.js', 'assets/js/academy.js',
        'assets/js/journal.js', 'assets/js/products.js', 'assets/js/event-utils.js',
        'assets/js/events.js', 'assets/js/reader-share.js', 'assets/js/product-compare.js',
        'assets/css/reader-share.css', 'assets/css/product-compare.css', 'assets/js/vendor/qrcode.js',
    );
    $files = in_array($path, $group, true) ? $group : array($path);
    // The build embeds file digests. A source checkout computes them on demand.
    static $digests = array(/* __LUXUREAT_ASSET_DIGESTS__ */);
    $hashes = array();
    foreach ($files as $file) {
        $hashes[] = $digests[$file] ?? hash_file('sha256', __DIR__ . '/' . $file);
    }
    $version = substr(count($hashes) === 1 ? $hashes[0] : hash('sha256', implode('', $hashes)), 0, 16);
    foreach ($files as $file) $versions[$file] = $version;
    return $version;
}
