# Contributing

Thanks for helping! Bug reports with a small HTML reproduction are the most useful thing you can send.

## Getting started

```bash
git clone https://github.com/brkgltmrk/skeleton-match.git
cd skeleton-match
npm install
npm test        # node:test
npm run lint    # ESLint
npx serve .     # then open examples/grid.html
```

## Guidelines

- **No runtime dependencies.** The package must stay plain ES modules and CSS.
- **Pure first.** Put logic in `src/core.js` (no DOM) where possible, and keep `src/dom.js` a thin layer over it. Core functions are easy to test in Node.js.
- **Tests.** Add tests for new behaviour and edge cases: empty input, zero sizes, Turkish or emoji text in names and class names, very large templates. DOM code is tested with the small fake in `test/fake-dom.js`; please also check changes in a real browser with the examples.
- **Template format.** Changing the JSON format needs a new `version` and a migration note in `CHANGELOG.md`.
- Run `npm test` and `npm run lint` before pushing; CI runs them on Node.js 20, 22 and 24.
- Add a line to the `Unreleased` section of `CHANGELOG.md`.

Security issues: please see [SECURITY.md](SECURITY.md) instead of opening a public issue.
