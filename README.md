# skeleton-match

[![CI](https://github.com/brkgltmrk/skeleton-match/actions/workflows/ci.yml/badge.svg)](https://github.com/brkgltmrk/skeleton-match/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

> **Türkçe özet:** Yükleme iskeletini (skeleton) gerçek içerikle piksel piksel aynı ölçüye getirir. Gerçek kartın kutu ölçülerini bir kez okur ve bundan iskelet şablonu üretir. Şablon `px` ya da container query (`cqw`) birimleriyle çizilebilir; `cqw` ile tek şablon her grid/carousel genişliğine uyar. Geliştirme modundaki denetleyici, iskelet gerçek içerikle değiştiğinde aradaki px farkını konsola yazar. Bağımlılık yok: sade JavaScript ve CSS.

Loading skeletons that are "about the right size" still make the page jump (layout shift) when the content arrives. **skeleton-match** measures a real card once and turns it into a skeleton with exactly the same boxes, then checks the result for you in development.

- **Measure, don't guess.** `measure(card)` reads the card and the elements you mark with `data-sk`; text becomes one bone per line, round elements become circles.
- **px or cqw.** `toHTML(template, { unit: 'cqw' })` makes every size a share of the skeleton's width, so one template fits any column width.
- **Auditor.** `watch(container)` logs `root height: skeleton 294px, real 300px (+6px)` whenever a skeleton is replaced by content that does not match.
- **Zero dependencies.** Plain ES modules (about 7 KB gzipped, with comments) and a 1.3 KB stylesheet. The template functions run in Node.js too, for server-side rendering.

## Installation

```bash
npm install skeleton-match
```

Until the package is on npm: `npm install github:brkgltmrk/skeleton-match#v0.1.0`. Needs a browser with container queries for `cqw` (Chrome/Edge 105+, Safari 16+, Firefox 110+).

## Usage

```html
<link rel="stylesheet" href="node_modules/skeleton-match/src/skeleton-match.css">

<article class="card">
  <img data-sk src="poster.jpg" alt="">
  <h3 data-sk>Kuzey Yıldızı</h3>
  <p data-sk>2021 · Dram</p>
</article>
```

```js
import { measure, toHTML, watch } from 'skeleton-match';

// Once, in development: measure a rendered card and save the template as JSON.
const template = measure(document.querySelector('.card'));

grid.innerHTML = toHTML(template, { unit: 'cqw' }).repeat(12);  // while loading
if (import.meta.env.DEV) watch(grid);                            // report mismatches
```

Runnable demos are in [`examples/`](examples): serve the repository root (for example `npx serve .`) and open `examples/grid.html` or `examples/carousel.html`.

## API

| Function | Description |
| --- | --- |
| `measure(el, { selector = '[data-sk]', lines = true, precision = 2 })` | Template of `el` and its matching descendants, in DOM order. Elements with no size are skipped. `data-sk="block\|text\|circle"` forces a kind. |
| `toHTML(template, { unit = 'px', className = 'sk', boneClassName = 'sk-bone', name, animate = true })` | HTML string. `px`: fixed size. `cqw`: `width: 100%`, the measured aspect ratio, bones in `cqw`. Root gets `aria-hidden="true"`. |
| `createSkeleton(template, options)` | Same as `toHTML`, as an element. Pass `document` for other documents. |
| `audit(skeletonEl, realEl, { tolerance = 1, textWidth = false, selector, name, logger = console })` | Measures both and logs the differences. Returns the `Diff[]`. |
| `watch(container, { skeleton = '[data-sk-root]', tolerance = 1, textWidth = false, settle = 3000, name, logger, onReport })` | Development helper. When a skeleton is replaced at the same position, waits for images (up to `settle` ms) and two frames, then audits. Returns `stop()`. |
| `fromRects(root, items, { precision })` | Builds a template from plain rectangles (no DOM). |
| `compare(skeleton, real, { tolerance = 1, textWidth = false })` | `Diff[]` between two templates: `{target, index, kind, prop, skeleton, real, delta}`. |
| `formatReport(diffs, { name, tolerance })` | The console text used by `audit` and `watch`. |
| `assertTemplate(template)` | Throws `TypeError` for an invalid template. |

**Template format** (`version: 1`): `{ version, width, height, radius, boxes: [{ x, y, w, h, r, kind }] }`, all in px relative to the card's top-left corner. It is plain JSON, so you can commit it next to the component and render skeletons on the server with `skeleton-match/core`.

**Styling.** The stylesheet adds the shimmer, dark mode and `prefers-reduced-motion` support. Override `--sk-color`, `--sk-highlight` and `--sk-duration` on `.sk`.

## Limitations

- **The template is a snapshot.** If the card's layout changes with its content (a title that wraps to two lines on some cards), the skeleton matches one case; the auditor shows you which.
- **`cqw` scales everything proportionally.** The skeleton only matches at other widths when the real card scales the same way, for example with `container-type: inline-size` and `cqw` font sizes and spacing (see the grid example). With fixed `px` text, measure at each breakpoint or use `px` templates.
- **Text width is not compared by default.** The width of a line depends on its words, not on the layout. Use `textWidth: true` to include it.
- **Measure an idle element.** Measurements use `getBoundingClientRect()`, so transforms and running animations affect them.
- **`watch()` matches by position.** It expects each skeleton to be replaced one-for-one in the same parent. It is a development tool; do not ship it to production.
- **The root border radius is in px**, even in `cqw` mode (a container cannot use its own `cq` units).

## License

[MIT](LICENSE) © Burak Gültomruk
