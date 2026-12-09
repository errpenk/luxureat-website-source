<?php
define('ABSPATH', __DIR__);
class WP_Error { public function __construct(public $code, public $message, public $data = null) {} }
function is_wp_error($v) { return $v instanceof WP_Error; }
function add_action(...$args) {}
function get_post_meta($id, $key, $single = true) { return $GLOBALS['meta'][$id][$key] ?? ''; }
function get_post($id) { return $GLOBALS['attachments'][$id] ?? null; }
function get_post_mime_type($post) { return (is_object($post) ? $post : get_post($post))->post_mime_type; }
function wp_get_attachment_url($id) { return 'https://example.test/uploads/current-' . $id . '.mp4'; }
function luxureat_origin_upload_images($v) { return $v; }
function luxureat_cms_posts($kind) { return $GLOBALS['posts']; }
function luxureat_cms_post(...$args) { return $GLOBALS['post']; }
function get_the_title($post) { return $post->post_title; }
function get_the_excerpt($post) { return $post->post_excerpt; }
function get_the_post_thumbnail_url($id, $size) { return 'https://example.test/uploads/current-cover.webp'; }
function wp_strip_all_tags($v) { return strip_tags($v); }
function apply_filters($name, $value) { $GLOBALS['detail_filter_calls'] = ($GLOBALS['detail_filter_calls'] ?? 0) + 1; return $value; }
function do_blocks($value) { return str_replace('<!-- wp:html -->', '', str_replace('<!-- /wp:html -->', '', $value)); }
function do_shortcode($value) { return str_replace('[fixture_ingredient]', '<li>Fixture ingredient</li>', $value); }
function esc_html($v) { return htmlspecialchars($v, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function esc_attr($v) { return esc_html((string) $v); }
function esc_url($v) { return esc_attr($v); }
require __DIR__ . '/../theme/content-runtime.php';
require __DIR__ . '/../theme/recipe-runtime.php';
function check($ok) { if (!$ok) throw new RuntimeException('Recipe runtime assertion failed'); }
$body = '<p>Current summary</p><p>Time：10 min · Difficulty：Easy · Serves：1 serving</p><h2>Ingredients for Current Recipe</h2><ul><li>Keep <em>fresh</em> eggs</li></ul><h2>Method</h2><ol><li>Cook <strong>gently</strong></li></ol><h2>Estimated nutrition per serving</h2><dl><dt>Energy</dt><dd>250 <abbr>kcal</abbr></dd></dl><h2>More Recipes</h2><p>Keep this <a href="/en/recipe/another/">authored link</a>.</p>';
$slots = luxureat_recipe_body_slots($body, 'Current summary');
check($slots['time'] === '10 min' && $slots['difficulty'] === 'Easy' && $slots['servings'] === '1 serving');
check($slots['ingredients'] === array('Keep <em>fresh</em> eggs') && $slots['steps'] === array('Cook <strong>gently</strong>'));
check($slots['nutrition'] === array(array('Energy', '250 <abbr>kcal</abbr>')));
check(str_contains($slots['extraHtml'], 'More Recipes') && str_contains($slots['extraHtml'], 'authored link') && !str_contains($slots['extraHtml'], 'Current summary'));
$empty = luxureat_recipe_body_slots('', 'Current summary');
check($empty['ingredients'] === array() && $empty['nutrition'] === array() && $empty['time'] === '' && $empty['extraHtml'] === '');
$changed = luxureat_recipe_body_slots(str_replace('Current summary', 'Changed body opening', $body) . '<table><tr><td>Keep new table</td></tr></table><ul><li>A new second list</li></ul>', 'Current summary');
check(str_contains($changed['extraHtml'], 'Changed body opening') && str_contains($changed['extraHtml'], '<table>') && str_contains($changed['extraHtml'], 'A new second list'));
$zh = luxureat_recipe_body_slots('<p>时间：10分钟 · 难度：简单 · 份量：1人份</p><h2>食材</h2><ul><li>鸡蛋</li></ul>', '');
check($zh['time'] === '10分钟' && $zh['ingredients'] === array('鸡蛋'));
$GLOBALS['post'] = (object) array('ID' => 1, 'post_status' => 'publish', 'post_password' => '', 'post_title' => 'Current WP title', 'post_excerpt' => 'Current summary', 'post_content' => $body);
$GLOBALS['posts'] = array($GLOBALS['post']);
$GLOBALS['meta'][1] = array('_luxureat_source_id' => 'en-recipe-current', '_luxureat_lang' => 'en', '_luxureat_recipe_data' => json_encode(array('order' => 0, 'recipe' => array('region' => 'Italy', 'nutritionNote' => 'Separate WP nutrition note'), 'video' => array('attachmentId' => 7, 'src' => 'https://stale.test/old.mp4', 'description' => 'Current WP caption'), 'extraVideoIds' => array(8), 'extraVideoRatios' => array(0.5625))));
foreach (array(7, 8) as $id) $GLOBALS['attachments'][$id] = (object) array('ID' => $id, 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_password' => '', 'post_mime_type' => 'video/mp4');
$article = luxureat_recipe_article($GLOBALS['post']);
check($article['title'] === 'Current WP title' && $article['video']['src'] === wp_get_attachment_url(7) && $article['extraVideos'] === array(wp_get_attachment_url(8)));
$index = (array) luxureat_recipe_data('en')['articles'];
check(count($index) === 1 && $index['en-recipe-current']['recipe']['ingredients'] === array('Keep fresh eggs') && $index['en-recipe-current']['recipe']['time'] === '10 min');
foreach (array('bodySlots', 'cmsHtml', 'video', 'extraVideos') as $key) check(!isset($index['en-recipe-current'][$key]));
check((array) luxureat_recipe_data('zh')['articles'] === array());
$html = luxureat_cms_recipe_content($body, 'en-recipe-current', 'https://example.test/current.webp');
check(str_contains($html, wp_get_attachment_url(7)) && str_contains($html, 'Current WP caption') && !str_contains($html, 'stale.test'));
$note = '<p>Nutrition note: Current authored <em>note</em></p>';
$html = luxureat_cms_recipe_content(str_replace('</dl>', '</dl>' . $note, $body), 'en-recipe-current', 'https://example.test/current.webp');
check(str_contains($html, $note) && !str_contains($html, 'Separate WP nutrition note') && strpos($html, $note) > strpos($html, '</dl>'));
foreach (array('draft', 'private', 'trash') as $status) { $GLOBALS['post']->post_status = $status; check(is_wp_error(luxureat_recipe_article($GLOBALS['post'])) && (array) luxureat_recipe_data('en')['articles'] === array()); }
$GLOBALS['post']->post_status = 'publish'; $GLOBALS['post']->post_password = 'protected'; check(is_wp_error(luxureat_recipe_record($GLOBALS['post'])));
$GLOBALS['post']->post_password = ''; $GLOBALS['attachments'][7]->post_status = 'trash'; check(is_wp_error(luxureat_recipe_record($GLOBALS['post'])));
echo "PASS recipe native prose slots, Unicode/inline formatting, empty body, preserved authored tails/notes, exact current WP videos, body-free language index and public-only isolation.\n";

function sanitize_text_field($v) { return trim(strip_tags($v)); }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
function esc_url_raw($v, $types) { return $v; }
require __DIR__ . '/../theme/recipe-editor.php';
$data = json_decode($GLOBALS['meta'][1]['_luxureat_recipe_data'], true);
$data['custom'] = 'Keep manual field'; $data['video']['custom'] = 'Keep video field'; $data['recipe']['custom'] = 'Keep recipe field';
$data['relatedKnowledge'] = array(array('label' => 'Old label', 'href' => '/en/blog/old/', 'custom' => 'Keep link field'));
$GLOBALS['meta'][1]['_luxureat_recipe_data'] = json_encode($data);
$GLOBALS['attachments'][7]->post_status = 'inherit';
$GLOBALS['attachments'][9] = (object) array('ID' => 9, 'post_type' => 'attachment', 'post_status' => 'inherit', 'post_password' => '', 'post_mime_type' => 'image/webp');
function wp_get_original_image_url($id) { return wp_get_attachment_url($id); }
$input = array('order' => '-1', 'productCategories' => 'truffle, pasta', 'recipe' => array('oil' => 'Edited oil', 'allergens' => ''), 'video' => array(array('src' => '8', 'poster' => '9', 'description' => 'Edited caption')), 'groups' => array('extraVideos' => '1', 'relatedKnowledge' => '1'), 'extraVideos' => array(array('_key' => 'new', 'src' => '7', 'ratio' => '1.777778'), array('_key' => '0', 'src' => '8', 'ratio' => '0.5625')), 'relatedKnowledge' => array(array('_key' => '0', 'label' => 'Current link', 'href' => '/en/blog/current/#section')));
$edited = luxureat_recipe_editor_data($GLOBALS['post'], $input);
check(!is_wp_error($edited) && $edited['order'] === -1 && $edited['productCategories'] === array('truffle', 'pasta'));
check($edited['custom'] === 'Keep manual field' && $edited['recipe']['custom'] === 'Keep recipe field' && $edited['video']['custom'] === 'Keep video field');
check($edited['recipe']['oil'] === 'Edited oil' && $edited['recipe']['allergens'] === '' && $edited['video']['attachmentId'] === 8 && $edited['video']['posterAttachmentId'] === 9);
check($edited['extraVideoIds'] === array(7, 8) && $edited['extraVideoRatios'] === array(1.777778, 0.5625) && $edited['relatedKnowledge'][0]['custom'] === 'Keep link field');
foreach (array(array('order' => '1.1'), array('productCategories' => '../bad'), array('recipe' => 'bad'), array('video' => array(array('src' => '9'))), array('groups' => 'bad')) as $bad) check(is_wp_error(luxureat_recipe_editor_data($GLOBALS['post'], $bad)));
$bad = $input; $bad['extraVideos'][0]['ratio'] = '0'; check(is_wp_error(luxureat_recipe_editor_data($GLOBALS['post'], $bad)));
$bad = $input; $bad['relatedKnowledge'][0]['href'] = 'javascript:bad'; check(is_wp_error(luxureat_recipe_editor_data($GLOBALS['post'], $bad)));
$clear = luxureat_recipe_editor_data($GLOBALS['post'], array('video' => array(array('src' => '')), 'groups' => array('extraVideos' => '1', 'relatedKnowledge' => '1')));
check(!isset($clear['video']) && $clear['extraVideoIds'] === array() && $clear['relatedKnowledge'] === array());
echo "PASS recipe editor current-language notes/order/categories, separate video/poster roles, repeat ordering/removal and preservation of unknown manual fields.\n";

$seo = luxureat_recipe_seo($article);
check($seo['ingredients'] === array('Keep fresh eggs') && $seo['instructions'] === array('Cook gently') && $seo['totalTime'] === 'PT10M');
$article['bodySlots']['time'] = '1小时30分钟'; check(luxureat_recipe_seo($article)['totalTime'] === 'PT1H30M');
$article['bodySlots'] = $empty; $seo = luxureat_recipe_seo($article);
check($seo['ingredients'] === array() && $seo['instructions'] === array() && $seo['nutrition'] === '' && $seo['totalTime'] === '');
echo "PASS recipe structured data derives current native ingredients/method/nutrition/yield/time and preserves intentional empty fields.\n";

$intro_list = luxureat_recipe_body_slots(str_replace('<h2>Ingredients', '<h2>Shopping reminder</h2><ul><li>Keep this unrelated list in prose</li></ul><h2>Ingredients', $body), 'Current summary');
check($intro_list['ingredients'] === array('Keep <em>fresh</em> eggs') && str_contains($intro_list['extraHtml'], 'Shopping reminder') && str_contains($intro_list['extraHtml'], 'Keep this unrelated list in prose'));
echo "PASS new introductory lists retain their heading and do not replace the ingredient/method/nutrition slots.\n";

$article['bodySlots']['time'] = '30–40 min'; check(luxureat_recipe_seo($article)['totalTime'] === 'PT30M');

$named = luxureat_recipe_body_slots(str_replace('Current summary', 'Current WP title: Current summary', $body), 'Current summary', 'Current WP title');
check(!str_contains($named['extraHtml'], 'Current summary') && str_contains($named['extraHtml'], 'authored link'));
$named_zh = luxureat_recipe_body_slots('<p>番茄罗勒意式烤面包：成熟番茄与橄榄油。</p><h2>相关食谱</h2><p>保留链接</p>', '成熟番茄与橄榄油。', '番茄罗勒意式烤面包');
check(!str_contains($named_zh['extraHtml'], '成熟番茄') && str_contains($named_zh['extraHtml'], '保留链接'));
$changed_intro = luxureat_recipe_body_slots('<p>Current WP title: New authored opening</p>', 'Current summary', 'Current WP title');
check(str_contains($changed_intro['extraHtml'], 'New authored opening'));
echo "PASS titled summary deduplication in both languages preserves related links and genuinely different copy.\n";

$index_slots = luxureat_recipe_body_slots($body, 'Current summary', '', true);
foreach (array('time','difficulty','servings','ingredients') as $key) check($index_slots[$key] === $slots[$key]);
check($index_slots['steps'] === array() && $index_slots['nutrition'] === array() && $index_slots['extraHtml'] === '');
$GLOBALS['post']->post_content = '<!-- wp:html --><p>Time: 5 min · Difficulty: Easy · Serves: 2</p><h2>Ingredients</h2><ul>[fixture_ingredient]</ul><!-- /wp:html -->';
$GLOBALS['post']->post_password = '';
$GLOBALS['attachments'][7]->post_status = 'inherit';
$GLOBALS['detail_filter_calls'] = 0;
$index = (array) luxureat_recipe_data('en')['articles'];
check($GLOBALS['detail_filter_calls'] === 0 && $index['en-recipe-current']['recipe']['ingredients'] === array('Fixture ingredient'));
check($index['en-recipe-current']['recipe']['time'] === '5 min');
$GLOBALS['post']->post_content = '';
$empty_index = (array) luxureat_recipe_data('en')['articles'];
check($empty_index['en-recipe-current']['recipe']['ingredients'] === array() && $empty_index['en-recipe-current']['recipe']['time'] === '');
luxureat_recipe_article($GLOBALS['post']);check($GLOBALS['detail_filter_calls'] === 1);
echo "PASS lightweight index preserves blocks/shortcodes, facts, ingredients and intentional empties without running detail image filters; readers still run them.\n";

foreach (array('相关食谱','Related recipes','More Recipes') as $heading) {
  $related='<h2>'.$heading.'</h2><p>Try <a href="/recipe/current/">Current recipe</a>.</p><p>Read <a href="https://example.test/guide/">Current guide</a>.</p><h2>Next section</h2><p>Keep following prose</p>';
  $grouped=luxureat_recipe_related_html($related);
  check(substr_count($grouped,'class="lux-recipe-related"')===1 && str_contains($grouped,'</section><h2>Next section</h2>'));
  check(str_contains($grouped,'href="/recipe/current/"') && str_contains($grouped,'https://example.test/guide/') && str_contains($grouped,'Keep following prose'));
  check(luxureat_recipe_related_html($grouped)===$grouped);
  $slotted=luxureat_recipe_body_slots($related,'');
  check(str_contains($slotted['extraHtml'],'lux-recipe-related'));
}
check(luxureat_recipe_related_html('<p>Unchanged prose</p>')==='<p>Unchanged prose</p>');
