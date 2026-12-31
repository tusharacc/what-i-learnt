# Requirements changelog

Newest first. One entry per factory iteration.

## v2 — 2026-12-31 — task `t-20261231-2dfc`

- **Added**: UC-004, UC-005, UC-006
- **Changed**: UC-001 (acceptance_criteria), UC-003 (acceptance_criteria)

The author wants one unified theme so the author's preview and the reader's published article look the same. They also want pick-and-choose formatting through a context menu and image upload from the editor.

## v1 — 2026-12-31 — task `t-20261231-4738`

- **Added**: UC-001, UC-002, UC-003
- **New actors**: A-author, A-reader, A-github-pages

The developer chose HTML only, with a local server that reads and writes `_posts/`, and with editor files excluded from the Jekyll build. The requirements record these decisions and require that the public site and GitHub rendering stay unaffected.
