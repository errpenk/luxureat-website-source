<?php
define('ABSPATH', __DIR__);
function add_action(...$args) {}
class WP_Error {
    function __construct(public $code, public $message, public $data) {}
}
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/product-detail.php';
function check($ok) { if (!$ok) throw new RuntimeException('Product body slot assertion failed.'); }
$body = '<p>Original summary</p><h2>WordPress heading 更新</h2><ul><li>Keep <em>formatting</em> &amp; text</li></ul><dl><dt>Size</dt><dd><strong>100 g</strong></dd><dt>Origin</dt><dd>Italy</dd></dl><figure><img src="https://example.test/body-gallery.webp" alt="Separate gallery role"></figure>';
$slots = luxureat_product_body_slots($body, array('Original summary', 'Edited native excerpt'), array('media' => array('https://example.test/body-gallery.webp')));
check(!str_contains($slots['proseHtml'], 'Original summary'));
check(str_contains($slots['proseHtml'], 'WordPress heading 更新') && str_contains($slots['proseHtml'], '<em>formatting</em>'));
check($slots['facts'] === array(array('labelHtml' => 'Size', 'valueHtml' => '<strong>100 g</strong>'), array('labelHtml' => 'Origin', 'valueHtml' => 'Italy')));
check(!str_contains($slots['proseHtml'], 'body-gallery.webp'));
$edited = luxureat_product_body_slots(str_replace('Original summary', 'Edited body paragraph', $body), array('Original summary', 'Edited native excerpt'));
check(str_contains($edited['proseHtml'], 'Edited body paragraph'));
$empty = luxureat_product_body_slots('', array('Original summary'));
check($empty === array('proseHtml' => '', 'facts' => array()));
$no_facts = luxureat_product_body_slots('<h2>Edited structure</h2><p>Current prose</p><table><tr><td>Keep new table</td></tr></table>', array());
check($no_facts['facts'] === array() && str_contains($no_facts['proseHtml'], '<table>'));
check(str_contains(luxureat_product_prose_html($slots['proseHtml']), '<section><h3>WordPress heading 更新</h3>'));
check(luxureat_product_prose_html('<p>Current paragraph</p>') === '<p>Current paragraph</p>');
check(luxureat_product_prose_html('') === '');
echo "PASS product prose/facts from current WP body, Unicode/inline formatting, separate gallery role, intentional empty body and new structure; no metadata prose fallback.\n";

$tail = luxureat_product_body_slots($body . '<p>New paragraph after all existing blocks</p><figure><img src="https://example.test/new-body-image.webp" alt="New image"></figure>', array('Original summary'), array('media' => array('https://example.test/body-gallery.webp')));
check(str_contains($tail['proseHtml'], 'New paragraph after all existing blocks') && str_contains($tail['proseHtml'], 'new-body-image.webp') && !str_contains($tail['proseHtml'], 'body-gallery.webp'));
$tail = luxureat_product_body_slots('<dl><dt>Size</dt><dd>100 g</dd></dl><p><a href="/guide/">Known reference</a></p><p><a href="/new/">New authored link</a></p>', array(), array('links' => array(array('href' => '/guide/', 'label' => 'Known reference'))));
check(!str_contains($tail['proseHtml'], 'Known reference') && str_contains($tail['proseHtml'], 'New authored link'));

$summary = '<section class="lux-product-summary-table"><h2>Authored summary</h2><table><tr><th scope="row">Ingredients</th><td>Current formulation</td></tr></table></section>';
$slotted = luxureat_product_body_slots($body . $summary, array('Original summary'));
check(str_contains($slotted['summaryHtml'], 'Current formulation') && !str_contains($slotted['proseHtml'], 'Authored summary'));
check(!isset(luxureat_product_body_slots('', array())['summaryHtml']));

check(str_contains($slotted['summaryHtml'], 'id="lux-product-information"') && str_contains($slotted['summaryHtml'], 'tabindex="-1"'));

$heading = '<h2>Overview <em>更新</em></h2>';
$table = '<table><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody><tr><th scope="row">A</th><td>12<small>Units</small></td></tr></tbody><tbody><tr><th colspan="2">Group</th></tr><tr><th scope="row">B</th><td><p>More</p></td></tr></tbody></table>';
$label = '<figure id="lux-product-label"><img src="/label.webp" alt="Example"></figure>';
$overview = luxureat_product_body_slots('<section class="lux-product-summary-table">' . $heading . "\n" . $table . $label . '</section>', array())['summaryHtml'];
check(str_contains($overview, '<details class="lux-product-overview"><summary>' . $heading . '</summary>' . $table . '</details>'));
check(substr_count($overview, '<table>') === 1 && strpos($overview, $label) > strpos($overview, '</details>'));
foreach (array($heading, $table, '<h2></h2>' . $table, $heading . '<p>Separate</p>' . $table) as $custom) {
    $html = luxureat_product_body_slots('<section class="lux-product-summary-table">' . $custom . '</section>', array())['summaryHtml'];
    check(str_contains($html, $custom) && !str_contains($html, '<details'));
}
echo "PASS native collapsed overview, original comparison rows, separate label and custom markup.\n";

$faq = '<section class="lux-product-faq"><h2>Questions</h2><details><summary>Test?</summary><p>Answer</p></details></section>';
$with_faq = luxureat_product_body_slots($body . $summary . $faq, array('Original summary'));
check($with_faq['summaryHtml'] === $slotted['summaryHtml'] && $with_faq['proseHtml'] === $slotted['proseHtml']);
check(str_contains($with_faq['faqHtml'], 'id="lux-product-faq"') && str_contains($with_faq['faqHtml'], 'tabindex="-1"'));
check(str_contains($with_faq['faqHtml'], '<summary>Test?</summary><p>Answer</p>'));
check(!isset(luxureat_product_body_slots('<section class="lux-product-faq"><h2>Questions</h2></section>', array())['faqHtml']));
