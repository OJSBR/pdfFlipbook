# Changelog

All notable changes to this plugin are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
version numbers follow the PKP four-part scheme used in `version.xml`.

## [Unreleased]

## [5.0.0.0] - 2026-11-26

### Changed
- Renumbered: the first number now names the application line (5 = 3.5, 4 = 3.4,
  3 = 3.3), so an installation that upgrades the application is always offered the
  newer line. No code changes since the previous release.

## [0.5.0.0] - 2026-09-30

### Added
- Settings per press: **replace the PDF link with the flipbook button** on the book and chapter
  pages and, when it is replaced, **keep the label of the PDF link** (and the theme's look for it)
  instead of *Flip through*. Both off by default: the button still sits next to the PDF link.
  Links of other formats are never touched, and the PDF viewer stays one click away from
  *View as PDF* in the flipbook. Translated into the 38 languages of the plugin.

### Fixed
- **Browsers kept the files of the previous release after an update.** The button script and
  stylesheet carried `?v={OMP version}`, which does not change when only the plugin is updated,
  and the reader page loaded its files with no version at all. All of them now carry the plugin
  version.

## [0.4.0.0] - 2026-09-15

### Security
- PDF.js is called with `isEvalSupported: false`, closing CVE-2024-4367 (script run from a
  crafted font) for the PDF.js 3.11.174 shipped with the plugin.

### Changed
- The query parameter is now `reader=flipbook`; `leitor=folhear` from earlier releases still
  opens the flipbook, so shared links keep working.
- Locale keys, identifiers, comments and tests are in English; translations kept their text.
- The button script and stylesheet are files added to the book page; the reader page reads its
  configuration from data attributes and keeps the core `Templates::Common::Footer::PageFooter`
  hook. No inline script or style is left.
- Every URL and every translation in an attribute of the templates is escaped.
- Hook callbacks are first-class callables returning `Hook::CONTINUE` / `Hook::ABORT`; nothing
  is registered while the site is under maintenance; the unused `settings.xml` is gone.
- PDF.js and StPageFlip moved to `lib/`.
- Tests: PHPUnit on `PKPTestCase` with the standard suite; Cypress runs in PKP's continuous
  integration on OMP; tests are no longer part of the release package.

## [0.3.0.3] - 2026-08-30

### Fixed
- **The button never appeared on a chapter's own landing page.** The plugin
  hooked `Templates::Catalog::Book::Details`, and OMP does not call that hook on
  the chapter page — it has its own, `Templates::Catalog::Chapter::*`. So on a
  book with chapters, the button was missing from exactly the page the reader
  lands on. Both hooks are now registered.
- **The button did not look like a button outside the publication-format box.**
  It was injected as a bare anchor and relied on the theme styling any link in
  its neighbourhood — true inside `.pub_format_*`, false in a chapter list, where
  only `.cmp_download_link` is styled and the button rendered as underlined text
  among real buttons. It now copies the class list of the PDF link next to it
  before adding its own, so it is a visual sibling of that link in any context
  and under any theme, instead of depending on one theme's generosity.

## [0.3.0.2] - 2026-08-30

### Fixed
- The button's icon rendered as an empty box wherever the theme does not style
  the surrounding links. The `::before` carried the FontAwesome codepoint but
  inherited the body font, so the glyph had nowhere to come from. It showed up
  correctly next to the book's own PDF only because the theme applies FontAwesome
  to download links inside the publication-format box; in a **chapter list**,
  where the same button is injected, the container gets no such treatment and the
  reader saw a tofu box. The font is now declared on the pseudo-element itself
  instead of being inherited.

## [0.3.0.1] - 2026-08-30

### Added
- Cypress specs (`cypress/tests/functional/PdfFlipbook.cy.js`): enabling the plugin,
  the flipbook button appearing next to the ordinary PDF link and the pages actually
  rendering, and navigation, zoom and the way back to the book page.
- A live demo link in the README.

## [0.3.0.0] - 2026-08-30

### Added
- First public release. Renders a PDF publication format as a page-turning book
  using StPageFlip and PDF.js, both vendored — no CDN. A "Read in flipbook" button
  sits next to the ordinary PDF link, so the traditional viewer stays untouched
  and the reader chooses.
- Lazy rendering with a bounded page cache, zoom from 0.5x to 2.5x, fullscreen,
  and remount on resize.
- Unit tests covering the rule that decides when the plugin takes over the
  request and locale integrity across all 38 locales.

[Unreleased]: https://github.com/OJSBR/pdfFlipbook/compare/0.4.0.0-omp3.5...stable-3_5_0
[0.4.0.0]: https://github.com/OJSBR/pdfFlipbook/releases/tag/0.4.0.0-omp3.5
[0.3.0.3]: https://github.com/OJSBR/pdfFlipbook/releases/tag/0.3.0.3-omp3.5
[0.3.0.2]: https://github.com/OJSBR/pdfFlipbook/releases/tag/0.3.0.2-omp3.5
[0.3.0.1]: https://github.com/OJSBR/pdfFlipbook/releases/tag/0.3.0.1-omp3.5
[0.3.0.0]: https://github.com/OJSBR/pdfFlipbook/releases/tag/0.3.0.0-omp3.5
