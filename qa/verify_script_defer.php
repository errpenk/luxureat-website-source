<?php
// WordPress parses tags; this self-check covers the attribute decisions and inline payload preservation.
class WP_HTML_Tag_Processor {
    private $tags; private $index = -1;
    function __construct($value) { $this->tags = json_decode($value, true); }
    function next_tag($name) { while (isset($this->tags[++$this->index])) if ($this->tags[$this->index]['tag'] === $name) return true; return false; }
    function get_attribute($name) { return $this->tags[$this->index]['attrs'][$name] ?? null; }
    function set_attribute($name, $value) { $this->tags[$this->index]['attrs'][$name] = $value; }
    function get_updated_html() { return json_encode($this->tags); }
}
$php = file_get_contents(__DIR__ . '/../scripts/build-luxureat-theme.mjs');
preg_match('/function luxureat_static_defer_scripts\(\$tag, \$handle\) \{.*?\n\}/s', $php, $match);
if (!$match) throw new RuntimeException('Missing script integration.');
eval($match[0]);
$tags = array(array('tag'=>'SCRIPT', 'attrs'=>array('id'=>'inline-before'), 'body'=>'window.native={html:"<img src=\"current.webp\"> deferred src= unchanged"};'), array('tag'=>'SCRIPT', 'attrs'=>array('src'=>'core.js')), array('tag'=>'SCRIPT', 'attrs'=>array('src'=>'existing.js', 'defer'=>true)), array('tag'=>'IMG', 'attrs'=>array('src'=>'current.webp')));
$input = json_encode($tags); $expected = $tags; $expected[1]['attrs']['defer'] = true;
$actual = luxureat_static_defer_scripts($input, 'luxureat-core');
if (json_decode($actual, true) !== $expected || luxureat_static_defer_scripts($actual, 'luxureat-core') !== $actual || luxureat_static_defer_scripts($input, 'unrelated') !== $input) throw new RuntimeException('Only external theme scripts may gain defer; inline native HTML, images and existing flags must survive.');
echo "PASS external theme script deferral preserves native inline HTML payloads, existing flags and unrelated tags.\n";
