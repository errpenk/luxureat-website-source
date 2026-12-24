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

The guide opens links in the current tab. The left tab restores the last step, recommended product and bulk choices for this tab's session, including after a language switch. Only the step, product slug and option identifiers are stored. Product details and links come from the current page. If session storage is disabled, closing and reopening the guide still preserves choices on the same page.

For a release, verify both languages in fresh tabs, including Escape, the return button, phone and email destinations, the WeChat overlay and the localized inquiry links. Change the recommendation, visit the product, return and reopen the guide. Check that a second selection on an inquiry page updates the product field and preserves the other fields without submitting a live inquiry.
