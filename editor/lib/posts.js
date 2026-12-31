const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { stripFrontMatter } = require('../public/frontmatter');

const POSTS_DIR = path.resolve(__dirname, '../../_posts');

function resolvePostPath(name) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9._ -]+\.html$/.test(name) ||
      name.includes('..') || path.basename(name) !== name) {
    throw new Error('Invalid HTML post name');
  }
  const file = path.resolve(POSTS_DIR, name);
  if (path.dirname(file) !== POSTS_DIR || fs.lstatSync(POSTS_DIR).isSymbolicLink() ||
      fs.lstatSync(file, { throwIfNoEntry: false })?.isFile() === false) {
    throw new Error('Invalid post path');
  }
  return file;
}

function listPosts() {
  return fs.readdirSync(POSTS_DIR, { withFileTypes: true })
    .filter(entry => {
      if (!entry.isFile() || !entry.name.endsWith('.html')) return false;
      try {
        resolvePostPath(entry.name);
        return true;
      } catch (error) {
        if (error.code) throw error;
        return false;
      }
    })
    .map(entry => entry.name).sort().reverse();
}

function readPost(name) {
  return fs.readFileSync(resolvePostPath(name), 'utf8');
}

function savePost(name, content) {
  const file = resolvePostPath(name);
  fs.accessSync(file);
  if (typeof content !== 'string' || stripFrontMatter(content) === content) {
    throw new Error('Start the post with front matter between two --- lines');
  }
  const temp = path.join(POSTS_DIR, '.editor-' + randomUUID());
  const fd = fs.openSync(temp, 'wx');
  try {
    try {
      fs.writeFileSync(fd, content);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, file);
  } finally {
    fs.rmSync(temp, { force: true });
  }
}

function slugify(title) {
  return title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function createPost({ title, date }) {
  if (typeof title !== 'string' || !slugify(title) || /[\r\n]/.test(title)) {
    throw new Error('Enter a title containing letters or numbers');
  }
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || !new Date(date).toISOString().startsWith(date)) {
    throw new Error('Enter a valid date');
  }
  title = title.trim();
  const name = date + '-' + slugify(title) + '.html';
  const heading = title.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const content = `---
layout: post
title: ${JSON.stringify(title)}
date: ${date}
hide_post_header: true
---
<article>
  <h1>${heading}</h1>
  <p>Start writing here.</p>
</article>
`;
  fs.writeFileSync(resolvePostPath(name), content, { flag: 'wx' });
  return { name, content };
}

module.exports = { POSTS_DIR, resolvePostPath, listPosts, readPost, savePost, createPost, slugify };
