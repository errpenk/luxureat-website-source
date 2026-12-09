# Yoast Chinese analysis adapter

This is the existing WordPress plugin, now tracked with the integration code. Install/update it as `luxureat-yoast-chinese/luxureat-yoast-chinese.php`; it is separate from the theme deployment.

For Chinese records only, the adapter supplies a word-separated copy through Yoast's documented `registerModification` API. Version 1.2 also maps Chinese sentence terminators (`。！？`) to the tokenizer's unconditional `!` delimiter. A period alone is insufficient because the fallback tokenizer expects the next sentence to begin with a capital letter. This normalization adds no words or sentences and leaves commas and genuinely long sentences intact.

It does not change saved content, frontend output, Yoast assessment rules, score thresholds or saved scores. Scores are calculated and saved by Yoast when an editor saves the record. English records are unaffected. Chinese analysis remains an approximation, not full native Chinese language support.

Check: `node qa/verify_yoast_chinese.cjs`.

API: https://developer.yoast.com/customization/yoast-seo/adding-custom-data-analysis/
