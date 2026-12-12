const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const journal = fs.readFileSync('theme/assets/js/journal.js', 'utf8');
const enterView = journal.slice(journal.indexOf('  const enterView ='), journal.indexOf('  const setReaderHash ='));
function reader(state) {
  const context = { window: {luxReaderPosition: panel => ({top: panel.scrollTop})}, history: { state }, body: { scrollTop: 0 }, stack: [], currentId: '', restoringEntry: true };
  vm.runInNewContext(enterView + '\nthis.enter = enterView;', context);
  return context;
}

const first = reader(null);
first.enter('parent', false);
first.body.scrollTop = 482;
first.enter('child', true);
first.enter('child', true);
assert.equal(first.stack.length, 1, 'Retrying the same text must not add another Back step');
assert.equal(first.stack[0].top, 482, 'Save the parent position before painting a loading indicator');
const reloaded = reader({luxReaderTrail: {id: 'child', parents: first.stack}});
reloaded.enter('child', false);
assert.equal(reloaded.stack[0].id, 'parent', 'Back must work as soon as the reloaded reader opens');
const fresh = reader(reloaded.history.state);
fresh.enter('unrelated', false);
assert.equal(fresh.stack.length, 0, 'Another text must not inherit stale Back steps');
console.log('PASS nested reader position, reload, retry and fresh entry.');
