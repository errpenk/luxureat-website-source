<?php
define('ABSPATH', __DIR__);
function add_action(...$args) {}
function is_404() { return !empty($GLOBALS['missing']); }
function is_user_logged_in() { return !empty($GLOBALS['logged']); }
function current_user_can($permission) { return !empty($GLOBALS['caps'][$permission]); }
require __DIR__ . '/../theme/team-analytics.php';
function luxureat_static_current_path() { return $GLOBALS['path'] ?? 'en/product'; }
function luxureat_static_aliases() { return array(); }
function luxureat_static_routes() { return array('en/product' => array()); }
$source = file_get_contents(__DIR__ . '/../theme/functions.php');
preg_match('/function luxureat_static_delay_analytics\(\$tag, \$handle, \$src\) \{.*?\n\}/s', $source, $match);
eval($match[0]);
$tag = '<script id="native-before">window.nativeConfig={current:true};</script><script async src="https://example.test/tag.js"></script><script id="native-after">currentConfig();</script>';
if (luxureat_static_delay_analytics($tag, 'google_gtagjs', '') !== '<template data-lux-analytics-scripts>' . $tag . '</template>') throw new RuntimeException('Native Google configuration must be inert until consent and preserved verbatim.');
if (luxureat_static_delay_analytics($tag, 'other', '') !== $tag) throw new RuntimeException('Unrelated scripts changed.');
$GLOBALS['path'] = 'unmanaged';
if (luxureat_static_delay_analytics($tag, 'google_gtagjs', '') !== $tag) throw new RuntimeException('Unmanaged pages changed.');
$GLOBALS['missing'] = true;
if (!str_starts_with(luxureat_static_delay_analytics($tag, 'google_gtagjs', ''), '<template')) throw new RuntimeException('An error page also needs consent.');
$GLOBALS['logged'] = true;
if (luxureat_analytics_staff()) throw new RuntimeException('Do not exclude ordinary customers.');
foreach (array('edit_posts','manage_options') as $cap) {
    $GLOBALS['caps'] = array($cap => true);
    foreach (array('google_gtagjs','googlesitekit-events-provider-content-events') as $handle) {
        if (luxureat_static_delay_analytics($tag, $handle, '') !== '') throw new RuntimeException('Staff should receive no Google loader.');
    }
    if (luxureat_static_delay_analytics($tag, 'other', '') !== $tag) throw new RuntimeException('Staff need normal site functionality.');
}
echo "PASS delayed Google tag preserves the complete native loader and configuration without executing before consent.\n";
