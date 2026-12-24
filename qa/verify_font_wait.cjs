const fs = require('node:fs'), assert = require('node:assert/strict');

// A slow or failed font must never hide an already rendered title.
const head = fs.readFileSync('theme/chinese-fonts.php', 'utf8');
assert.doesNotMatch(head, /<script|document\.fonts|lux-font-pending|visibility\s*:\s*hidden/);
assert.match(head, /data-lux-heading-glyphs/, 'Keep offline subset generation independent of JS');
for (const file of ['theme/assets/fonts/chinese/fonts.css', 'theme/chinese-fonts.php']) {
  const faces = fs.readFileSync(file, 'utf8').match(/@font-face\{[^}]+\}/g);
  assert(faces?.length, file);
  for (const face of faces) assert.match(face, /font-display:swap/, file);
}
for (const file of ['theme/integration.css', 'theme/assets/js/core.js']) {
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /lux-font-pending/, file);
}
console.log('PASS Chinese headings are visible independently of font readiness and script execution.');
