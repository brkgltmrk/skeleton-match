# Security Policy

## Supported versions

Only the latest `0.x` release receives fixes.

## Reporting a vulnerability

Please **do not** open a public issue. Use GitHub's private vulnerability reporting instead:
[Report a vulnerability](https://github.com/brkgltmrk/skeleton-match/security/advisories/new).

Include a description, the affected version and, if possible, a minimal reproduction. You should get a first reply within 7 days. Once a fix is released, the advisory will be published with credit to the reporter unless you prefer otherwise.

## Notes for users

- `toHTML()` escapes `className`, `boneClassName` and `name`, and validates every number in the template before writing it into a `style` attribute. Templates are still meant to come from your own code; do not render templates supplied by untrusted users.
- `watch()` and `audit()` are development tools. They log element measurements to the console; do not ship them to production.
