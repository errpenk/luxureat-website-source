# Shared action states

`theme/assets/css/buttons.css` owns the action palette and states for both languages. It is enqueued globally with a file modification cache key. Its named cascade layer intentionally owns important paint declarations so old page-specific important rules cannot split the system again. Page CSS still owns placement, dimensions, reveal behavior and image zoom.

| Role | Light surface | Dark surface | Hover / keyboard focus | Pressed |
| --- | --- | --- | --- | --- |
| Outlined action | Transparent, black text and frame | Transparent, white text and frame | Deep gold, white text | Darker gold, white text |
| Primary / image action | Tiffany fill, black text | Tiffany fill, black text | Deep gold, white text | Darker gold, white text |
| Inline action | Underlined deep teal | Underlined Tiffany | Gold text | Existing link behavior |
| Selected filter / page | Tiffany fill, black text | Tiffany fill, black text | Gold fill, white text | Darker gold, white text |

Gold is deliberately deep enough for white reading text. Focus has an additional contrasting outline; disabled controls remain visibly disabled and cannot acquire hover paint. Reduced-motion preferences remove state transitions. Image hover reveals its action; only hovering the action itself fills it gold. Enclosing-link keyboard focus forwards the state to non-focusable action labels.

For new native WordPress buttons, use `lux-button`, add `lux-button--primary` for a primary action, and put `data-lux-ui-tone="dark"` or `data-lux-ui-tone="light"` on the containing section when needed. WordPress Button blocks are covered too. Keep business labels, URLs and media in WordPress. Extend the existing selector map for new legacy components instead of creating a separate hover palette.


## Page-specific treatments

The home catalogue link and inline newsletter, product purchase action, certification card links and quote arrows, market data tabs, and China market/services closing links retain their page-owned paint and interaction styles by excluding them from the shared paint selectors. This restores the existing controls without copying their styles into the shared palette.

New-arrival recipe actions and recipe-page image actions have transparent white-framed defaults; new-arrival inquiry buttons start white. Their existing gold hover/focus treatment is retained. Private-label links use bright Tiffany on their photographic background, while partnership case source links have no underline in any state.
