# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-14

### Added

- `measure()`: reads a rendered card and its `[data-sk]` descendants into a JSON template; text is split into lines and clipped to its element, round elements become circles.
- `toHTML()` / `createSkeleton()`: render a template with `px` units or fluid `cqw` units on an inline-size container.
- `compare()`, `formatReport()`, `audit()`: pixel differences between a skeleton and the real content.
- `watch()`: development helper that audits each skeleton when it is replaced, after images load.
- `skeleton-match.css`: shimmer, dark mode, `prefers-reduced-motion`, custom properties.
- Grid (`cqw`) and carousel (`px`) examples.

[Unreleased]: https://github.com/brkgltmrk/skeleton-match/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/brkgltmrk/skeleton-match/releases/tag/v0.1.0
