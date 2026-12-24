# Purchase guide

Use Tools → LuxurEat 共享内容 → purchase-guide to edit the two synced WordPress patterns. Their names are the lookup keys, `LuxurEat Purchase Guide ZH` and `LuxurEat Purchase Guide EN`. Each language requires one published, unprotected pattern. The code never substitutes the other language.

Each top-level Gutenberg block has an Additional CSS class in the editor's Advanced panel. Keep that class when replacing copy or media. The image blocks must use the WordPress media library.

| Class | Purpose |
| --- | --- |
| `guide-title` | Heading. An optional middle dot separates the two parts. |
| `guide-intro` | Opening paragraph |
| `guide-logo`, `guide-partner`, `guide-photo` | Brand marks and photo, with contextual alternative text |
| `guide-flavor` | Starts a new flavor group |
| `guide-item-<post ID>` | Flavor note for the referenced native product, in the same language |

Move the paragraph to change product order. Titles, links, brand and thumbnail come from published products. Empty groups and unavailable products are omitted. Footer destinations and the WeChat block supply the contact actions.

The guide shares the first visit of the seasonal welcome. Dismissing an active welcome hands off to the guide. During the rest of the year the guide opens directly. A deep link, WeChat handoff or page exit suppresses automatic opening. The left tab allows manual access throughout the visit.

On phones, the introductory card uses the same dimensions as the seasonal welcome. The order screens reduce the photo and grow to fit their controls up to 92% of the small viewport height. On short screens the order scrolls above the contact row. In the two-column layout, the photo narrows from 40% to 30% of the card. Check that Back restores the original size in both languages and that reduced motion disables the transition.

The guide opens links in the current tab. The left tab restores the last step, recommended product and bulk choices for this tab's session, including after a language switch. Only the step, product slug and option identifiers are stored. Product details and links come from the current page. If session storage is disabled, closing and reopening the guide still preserves choices on the same page.

The theme bundles the shadow styles with the guide script. Phones up to 720 CSS pixels wide use the WordPress medium_large photo when available, with the original as a fallback. The welcome can start the photo and Chinese title and intro fonts before dismissal. The homepage and blog defer below-fold sections only for the automatic dialogs at the top of the page.

Chinese text uses separate WOFF2 ranges for the opening screen and the order steps. Edits continue to use the normal page fonts for any new glyphs. To refresh the compact ranges, run `python3 tools/pack-chinese-fonts.py --guide-only /path/to/inventories` with the code point inventory described in that tool, then run `npm run check`. Keep the inventory outside the repository.

For a release, verify both languages in fresh tabs, including Escape, the return button, phone and email destinations, the WeChat overlay and the localized inquiry links. Change the recommendation, visit the product, return and reopen the guide. Check that a second selection on an inquiry page updates the product field and preserves the other fields without submitting a live inquiry.
