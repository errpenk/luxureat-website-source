<?php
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
echo "PASS delayed Google tag preserves the complete native loader and configuration without executing before consent.\n";
