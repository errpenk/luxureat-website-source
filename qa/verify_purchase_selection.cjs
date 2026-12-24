const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("theme/assets/js/purchase-guide.js", "utf8");
assert.doesNotMatch(source, /_blank|window\.open\(/);
const logic = source.slice(source.indexOf("  const positions ="), source.indexOf("  function inquiry("));

// Model two pages that share a tab but have different product ordering.
const storage = new Map();
function page(groups, cooperation = true) {
  const radios = {use: [], repeat: [], flavors: []};
  for (const id of Object.keys(radios)) {
    radios[id] = Array.from({length: 4}, (_, i) => ({value: String(i), checked: false}));
  }
  const buy = {dataset: {}};
  const context = {
    buy,
    guide: {groups: groups.map(items => ({items: items.map(slug => ({slug}))})), cooperation},
    sessionStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    },
    find(selector) {
      const options = radios[selector.match(/^#(\w+)/)[1]];
      if (selector.endsWith(":checked")) return options.find(item => item.checked);
      if (selector.includes("input")) return options[Number(selector.match(/value="(\d+)"/)[1])];
      return {querySelectorAll: () => options};
    },
    updateBulk() {},
    changeView(view) { buy.dataset.step = view; }
  };
  vm.runInNewContext(logic + "\nthis.api = {rememberSelection, restoreSelection, selected, positions};", context);
  return {...context.api, radios, buy, context};
}

const first = page([["one"], ["two", "three"]]);
first.buy.dataset.step = "personal";
first.radios.flavors[1].checked = first.radios.use[2].checked = first.radios.repeat[0].checked = true;
first.positions[1] = 1;
first.rememberSelection();
const second = page([["three", "two"], ["one"]]);
second.restoreSelection();
assert.equal(second.buy.dataset.step, "personal");
assert.equal(second.selected("flavors"), "0");
assert.equal(second.positions[0], 0);
assert.equal(second.selected("use"), "2");
assert.equal(second.selected("repeat"), "0");
const removed = page([["one"]]);
removed.restoreSelection();
assert.equal(removed.buy.dataset.step, "start");
second.buy.dataset.step = "bulk";
second.radios.repeat[0].checked = false;
second.radios.repeat[3].checked = true;
second.rememberSelection();
first.restoreSelection();
assert.equal(first.buy.dataset.step, "bulk");
assert.equal(first.selected("repeat"), "3");
const noQuote = page([["one"]], false);
noQuote.restoreSelection();
assert.equal(noQuote.buy.dataset.step, "start");
delete first.context.sessionStorage;
first.rememberSelection();
first.restoreSelection();
assert.equal(first.buy.dataset.step, "bulk");
assert.equal(first.selected("repeat"), "3");
console.log("PASS same-tab purchase choices, reordered products, unavailable destinations and disabled storage.");
