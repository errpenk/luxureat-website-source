const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const runtime = read("theme/assets/js/brand.js");
const css = read("theme/integration.css");
const themeBuilder = read("theme/functions.php");

assert.ok(runtime.includes('window.LuxureatContact'));
assert.ok(runtime.includes("a[href^=\"mailto:\"]"));
assert.ok(!runtime.includes('roberto@'), 'Contact information comes from native content and settings');
assert.ok(runtime.includes('data.get("name")') && runtime.includes('data.get("inquiry_type")') && runtime.includes('data.get("company")') && runtime.includes('data.get("product_industry")') && runtime.includes('data.get("phone")'));
assert.ok(runtime.includes('["name", "inquiry_type", "message"]'));
assert.ok(runtime.includes('contactRequired: "请填写电子邮箱或电话/微信其中一种。"') && runtime.includes('Please provide either an email address or a phone / WeChat contact.'));
assert.ok(runtime.includes('email?.value') && runtime.includes('phone?.value'));
const prefill = runtime.slice(runtime.indexOf('  if (field("product_industry")) {'), runtime.indexOf('\n  const shake ='));
for (const [hash, expected] of [["#product=%E6%9D%BE%E9%9C%B2%E9%85%B1", "松露酱"], ["#product=Truffle%20sauce", "Truffle sauce"]]) {
  const input = { value: "" };
  let scrolled = false;
  vm.runInNewContext(prefill, { URLSearchParams, location: { hash, search: "" }, isQuoteForm: false, field: () => input,
    document: { getElementById: () => ({ scrollIntoView: () => { scrolled = true; } }) } });
  assert.equal(input.value, expected);
  assert.equal(scrolled, true);
}
assert.ok(runtime.includes('"酒店餐饮与专业供应": "Fornitura per hotel, ristorazione e professionisti"'));
assert.ok(runtime.includes('const subject = `${data.get("name")} + ${inquiryLabels[data.get("inquiry_type")]}`'));
assert.ok(css.includes('.lux-contact-field-error.is-shaking'));
assert.ok(css.includes('.lux-required-icon'));
assert.ok(css.includes('.lux-contact-services li:hover'));
assert.ok(css.includes('font-size: 16px'));
assert.ok(css.includes('.lux-contact-main'));
assert.ok(css.includes('.lux-contact-left'));
assert.ok(css.includes('--lux-footprint-detail-size: var(--lux-type-body-sm, 13px)'));
assert.ok(css.includes('.lux-footprint-card > p:not(.lux-footprint-role)'));
assert.ok(themeBuilder.includes("$recipient = get_option('admin_email');"));
assert.ok(themeBuilder.includes("wp_mail($recipient, $subject, $body, $headers)"));
assert.ok(themeBuilder.includes("$subject = $name . ' + ' . $inquiry_labels[$inquiry_type]"));
for (const label of ["Nome: ", "Azienda: ", "Prodotto / Settore: ", "Telefono / WeChat: ", "E-mail: ", "Messaggio:", "Non fornito"]) assert.ok(themeBuilder.includes(label));
assert.ok(themeBuilder.includes("$_POST['website']"));
assert.ok(themeBuilder.includes("($raw_email === '' && $phone === '')") && themeBuilder.includes("($raw_email !== '' && !is_email($email))"));
assert.ok(themeBuilder.includes("wp_ajax_nopriv_luxureat_contact"));

console.log("Contact form verification passed.");
