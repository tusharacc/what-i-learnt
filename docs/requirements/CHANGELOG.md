# Requirements changelog

Newest first. One entry per factory iteration.

## v3 — 2026-12-31 — task `t-20261231-dd50`

- **Added**: UC-007

The author asked for periodic auto-save that writes only when the post has changed. This is a new behaviour layered on the existing save flow of UC-003, so it gets its own use case that extends UC-003.

## v2 — 2026-12-31 — task `t-20261231-2dfc`

- **Added**: UC-004, UC-005, UC-006
- **Changed**: UC-001 (acceptance_criteria, goal, primary_actor, secondary_actors), UC-003 (acceptance_criteria)
- **New actors**: A-developer

A Reader never publishes a post, and the Author does not maintain the shared stylesheet. The developer and Claude create it, and the Author only consumes it. The actor roles in UC-001 and UC-004 are corrected to match.

## v1 — 2026-12-31 — task `t-20261231-4738`

- **Added**: UC-001, UC-002, UC-003
- **New actors**: A-author, A-reader, A-github-pages

The developer chose HTML only, with a local server that reads and writes `_posts/`, and with editor files excluded from the Jekyll build. The requirements record these decisions and require that the public site and GitHub rendering stay unaffected.
