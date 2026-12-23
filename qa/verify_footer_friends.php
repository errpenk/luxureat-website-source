<?php
define('ABSPATH', __DIR__);
require __DIR__ . '/../theme/footer-friends.php';
function esc_html($s) { return htmlspecialchars($s, ENT_QUOTES, 'UTF-8'); }
function esc_url($s, $protocols) { return esc_html($s); }
function wp_parse_url($s, $part) { return parse_url($s, $part); }
if (luxureat_footer_friends() !== '') throw new RuntimeException('Inactive plugin.');
if (!class_exists('baiduseo_seo')) {
    class baiduseo_common {
        static function baiduseo_url($type) { return 'example.test'; }
    }
    class baiduseo_seo {
        static function baiduseo_friends_hh($key) {
            echo '<span style="display:none">' . $key . '</span>';
            if ($GLOBALS['fail'] ?? false) throw new Exception('Unavailable');
            echo '<style>body{display:none}</style><script>unexpected()</script>';
            echo '<a href="/" target="_blank">Site</a>' . ($GLOBALS['links'] ?? '');
        }
    }
}
$marker = '<span hidden>' . md5('example.test') . '</span>';
if (luxureat_footer_friends() !== $marker) throw new RuntimeException('Empty exchanges must have no layout.');
$GLOBALS['links'] = '<li><a href="https://partner.test/" target="_blank">A &amp; B</a></li><a href="mailto:test@example.test" target="_blank">Skip</a>';
$expected = $marker . '<div class="lux-footer-friends baiduseo_linkhh_box"><span>友情链接</span><a href="https://partner.test/" target="_blank" rel="noopener">A &amp; B</a></div>';
if (luxureat_footer_friends() !== $expected) throw new RuntimeException('Display only actual web links.');
$GLOBALS['fail'] = true;
$depth = ob_get_level();
if (luxureat_footer_friends() !== '' || ob_get_level() !== $depth) throw new RuntimeException('Do not break footer on plugin failure.');
foreach (glob(__DIR__ . '/../theme/pages/*/*.php') as $page) {
    if (substr_count(file_get_contents($page), 'luxureat_footer_friends()') !== (str_ends_with($page, '/zh/index.php') ? 1 : 0)) throw new RuntimeException('Chinese homepage only.');
}
