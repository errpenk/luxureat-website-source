<?php
define('ABSPATH', __DIR__);
$root = __DIR__ . '/../.deploy/luxureat-static/';
require $root . 'asset-versions.php';
function check($ok, $message) { if (!$ok) throw new RuntimeException($message); }

// The browser copies the parent query string for these deferred files.
$group = array(
    'assets/js/core.js', 'assets/js/engagement.js', 'assets/js/academy.js',
    'assets/js/journal.js', 'assets/js/products.js', 'assets/js/event-utils.js',
    'assets/js/events.js', 'assets/js/reader-share.js', 'assets/js/product-compare.js',
    'assets/css/reader-share.css', 'assets/css/product-compare.css', 'assets/js/vendor/qrcode.js'
);
$digests = array();
foreach ($group as $path) $digests[] = hash_file('sha256', $root . $path);
$combined = substr(hash('sha256', implode('', $digests)), 0, 16);
foreach ($group as $path) {
    check(luxureat_asset_version($path) === $combined, "Loader version mismatch for $path");
}
$helper = file_get_contents($root . 'asset-versions.php');
$files = array_merge(array('integration.css', 'assets/fonts/chinese/fonts.css'),
    glob($root . 'assets/css/*.css'), glob($root . 'assets/js/*.js'),
    glob($root . 'assets/js/vendor/*.js'), glob($root . 'assets/fonts/chinese/headings/*.woff2'));
foreach ($files as $file) {
    $path = str_replace($root, '', $file);
    $hash = hash_file('sha256', $root . $path);
    check(str_contains($helper, "'$path' => '$hash'"), "Missing or stale build digest for $path");
    if (!in_array($path, $group, true)) {
        check(luxureat_asset_version($path) === substr($hash, 0, 16), "Unexpected version for $path");
    }
}
echo "PASS content-based asset versions, deferred dependencies and font digests.\n";
