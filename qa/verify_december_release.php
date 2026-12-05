<?php
$theme = '.deploy/luxureat-static/';
$functions = file_get_contents($theme . 'functions.php');
if (!str_contains($functions, "wp_safe_redirect(get_template_directory_uri() . '/' . \$files[\$request_path][0], 302)")) throw new RuntimeException('PDF entry must use range-capable static delivery.');
if (!str_contains($functions, "get_the_date('c', \$post)") || !str_contains($functions, "get_the_modified_date('c', \$post)")) throw new RuntimeException('Structured article dates must come from actual WordPress records.');
define('ABSPATH', '/test/');
$updates = require $theme . 'editorial-data.php';
if (count($updates) !== 30 || count(array_unique(array_column($updates, 'id'))) !== 30) throw new RuntimeException('Editorial scope changed.');
foreach ($updates as $update) {
    if (!preg_match('/^2026-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $update['date']) || !preg_match('/^[a-f0-9]{64}$/', $update['hash']) || !$update['meta']['_yoast_wpseo_focuskw'] || !$update['meta']['_yoast_wpseo_canonical']) throw new RuntimeException('Missing concurrent-edit guard or SEO metadata.');
    if (str_contains($update['body'], '__LUX_MEDIA__')) throw new RuntimeException('Unresolved media.');
}
$news = json_decode(file_get_contents($theme . 'news-manifest.json'), true);
$news = array_values(array_filter($news, fn($item) => $item['id'] === 'italian-truffle-meets-eastern-umami'));
if (count($news) !== 2) throw new RuntimeException('Two translations required.');
foreach ($news as $item) {
    if ($item['cover'] !== 'media/brand-news/soy-wasabi-truffle-cover.webp' || substr_count($item['body'], '<img ') !== 2 || !$item['focusKeyword'] || !$item['seoTitle'] || !$item['metaDescription']) throw new RuntimeException('Missing cover, body images or provided SEO.');
}
echo "December release: bilingual news, reviewed 30-post scope, metadata guards and static PDF delivery passed.\n";
