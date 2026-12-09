const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const plugin = fs.readFileSync(path.join(__dirname, '../integrations/yoast-chinese/luxureat-yoast-chinese.php'), 'utf8');
const start = plugin.indexOf('const segmenter =');
const end = plugin.indexOf('const content =');
const separate = vm.runInNewContext(`${plugin.slice(start, end)} separate;`, {
  Intl,
  window: {wp: {data: {select: () => ({getFocusKeyphrase: () => '示例品牌'})}}},
});

assert.equal(separate('English sentences. Keep 1.5 intact!'), 'English sentences. Keep 1.5 intact!');
const chinese = separate('示例品牌重视品质。欢迎了解！如何选择？');
assert.equal(chinese.match(/!/g).length, 3);
assert.equal(chinese.replace(/\s/g, ''), '示例品牌重视品质!欢迎了解!如何选择!');
assert.ok(chinese.includes('示例品牌'));
assert.ok(!separate('这是一段没有句号而且应该保持完整的长句').includes('!'));
assert.ok(separate('中英混排 1.5 kg。').includes('1.5'));
console.log('Chinese analysis preserves text, keyphrases, decimals and actual sentence boundaries.');
