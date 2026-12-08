# LuxurEat WordPress visual theme

WordPress owns the live articles, products, recipes, pages, shared copy, media, ordering, language associations and SEO. Edit these in WordPress. Original unpublished content keeps its original state.

This repository supplies the visual templates, CSS, fonts, fixed UI vectors, interaction scripts, native editors and WordPress read adapter under `theme/`. Managed page shells contain no source body. Reusable reader layouts use the current native route and content; no article catalog, business photograph, video, brochure or site-content JSON is bundled here.

`npm run check` builds the theme and checks native readers, editors, protected/empty states, current metadata and asset ownership. PHP and Node.js are required; the builder uses the standard `zip` command and has no npm dependencies.

Pushing `main` publishes the generated theme to `errpenk/luxureat-wordpress-theme`; the existing WordPress deployment connection installs it. The generated repository is a deployment target. Content edits in WordPress do not need a GitHub theme build.

Historical theme media paths resolve through aliases stored on WordPress attachments. Sitemap, crawler metadata and shared newsletter content derive from WordPress. The retired static-site generator, source content catalogs, business media copies, content exporter and temporary migration payloads are removed from the current tree. Git history retains the earlier versions for rollback.

The current WordPress-to-tawk knowledge sync runs on WordPress and tawk servers, independently of any local computer or Codex session. Its configuration reference, recovery steps and free-plan limits are documented in [integrations/tawk/README.md](integrations/tawk/README.md). Cloning this repository retrieves the integration code and recovery reference; it does not provision cloud accounts or recreate tawk workflows.
