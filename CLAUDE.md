# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

A personal Jekyll blog ("What I learnt!") hosted on GitHub Pages. Posts document real programming experiences — bugs, tools, experiments, and lessons from actual projects.

## Local development

```bash
bundle install                  # first time only; installs the github-pages gem set
bundle exec jekyll serve        # serve with live reload at http://localhost:4000
bundle exec jekyll build        # build static site to _site/
```

Use a Homebrew Ruby, not the macOS system Ruby (2.6, too old): `export PATH="/opt/homebrew/opt/ruby@3.4/bin:$PATH"`. The `Gemfile` uses the `github-pages` gem so local builds match what GitHub Pages runs.

If `bundle install` fails compiling the `openssl` gem, it has picked up Homebrew's `openssl@4`. Point it at version 3 and retry:

```bash
bundle config set --local build.openssl "--with-openssl-dir=/opt/homebrew/opt/openssl@3"
```

## Adding a new post

- **Markdown posts** go in `_posts/` as `YYYY-MM-DD-slug.md` with front matter:
  ```yaml
  ---
  title: "Post Title"
  date: YYYY-MM-DD
  ---
  ```
  `_config.yml` applies `layout: post` to every post by default, and the layout renders the title and date, so don't repeat the title as a heading.
- **HTML posts** go in `_posts/` as `YYYY-MM-DD-slug.html`. They are page fragments rendered inside `_layouts/post.html`, not full documents: no `<!DOCTYPE>`, `<html>`, `<head>` or `<body>`. Set `hide_post_header: true` if the post supplies its own header:
  ```yaml
  ---
  layout: post
  title: "Post Title"
  date: YYYY-MM-DD
  hide_post_header: true
  ---
  ```

## Post style and voice

Posts are written in first person, from direct personal experience. They describe real mistakes and what they taught — not tutorials or generic explainers. The writing is candid and often self-deprecating. Match this tone when drafting or editing posts.

## Site structure

- `_config.yml` — Jekyll config; uses `minima` theme with dark skin
- `_layouts/post.html` — shared post layout: design tokens, typography, components, auto-generated post header
- `_posts/` — all blog posts (markdown and HTML)
- `index.md` — home page
- `about.md`, `portfolio.md` — static pages linked in the nav header
- `assets/` — post images, plus `main.scss`, the site-wide dark stylesheet
- `docs/` — only a few old images; not build output (that goes to `_site/`, which is gitignored)
- `CNAME` — custom domain, `blogs.tusharsaurabh.com`

## HTML post conventions

Recent posts (`2026-02-13-claude-orchestrator-report.html`, `2026-03-18-does-code-assistant-need-large-models.html`) use a consistent dark-themed design with CSS variables (`--bg`, `--surface`, `--accent`, etc.), callout boxes, pipeline diagrams, and benchmark tables. Reuse this style for new HTML posts, preferring the variables and components already in `_layouts/post.html` over redefining them in the post.
