const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { stripFrontMatter } = require('../public/frontmatter');

test('preview removes only a complete leading front matter block', () => {
  const html = '<p>Hello</p>\n---\nMore\n---';
  for (const newline of ['\n', '\r\n']) {
    assert.equal(stripFrontMatter(['---', 'title: Test', '---', html].join(newline)), html);
  }
  assert.equal(stripFrontMatter('---\n---'), '');
  for (const text of [html, '---\ntitle: Test', '---\nx\n---extra', ' ----\n---']) {
    assert.equal(stripFrontMatter(text), text);
  }
});

test('local editor API', async t => {
  // Run a disposable copy so no test can modify the repository posts.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'post-editor-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const editor = path.join(root, 'editor');
  fs.cpSync(path.resolve(__dirname, '..'), editor, { recursive: true });
  const posts = path.join(root, '_posts');
  fs.mkdirSync(path.join(posts, 'images'), { recursive: true });
  fs.writeFileSync(path.join(posts, 'images/nested.html'), 'nested');
  fs.writeFileSync(path.join(posts, 'post.md'), 'markdown');
  fs.writeFileSync(path.join(root, 'outside.html'), 'outside');
  fs.symlinkSync('../outside.html', path.join(posts, 'link.html'));
  const server = require(path.join(editor, 'server')).createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const base = 'http://127.0.0.1:' + server.address().port;
  const api = (suffix = '', method = 'GET', data) =>
    fetch(base + '/api/posts' + suffix, { method, body: method === 'GET' ? undefined : JSON.stringify(data) });

  await t.test('serves sandboxed UI and confines static files', async () => {
    assert.match(await (await fetch(base)).text(), /<iframe[^>]* sandbox>/);
    assert.equal((await fetch(base + '/..%2Fserver.js')).status, 404);
    assert.equal((await fetch(base, { headers: { Origin: 'https://example.org' } })).status, 403);
  });

  await t.test('creates, lists, reads and atomically replaces an HTML post', async () => {
    const data = { title: 'A "Test" & Café!', date: '2026-03-18' };
    const created = await api('', 'POST', data);
    assert.equal(created.status, 201);
    const { name, content } = await created.json();
    assert.equal(name, '2026-03-18-a-test-cafe.html');
    assert.ok(content.startsWith('---\nlayout: post\ntitle: ' + JSON.stringify(data.title)));
    assert.match(content, /date: 2026-03-18\n/);
    assert.deepEqual(await (await api()).json(), [name]);
    const file = path.join(posts, name);
    const inode = fs.statSync(file).ino;
    for (const invalid of ['<p>Missing</p>', '---\nunclosed']) {
      assert.equal((await api('/' + name, 'PUT', { content: invalid })).status, 400);
    }
    assert.equal(fs.readFileSync(file, 'utf8'), content);
    const edited = content + '<p>Edited</p>';
    assert.equal((await api('/' + name, 'PUT', { content: edited })).status, 200);
    assert.notEqual(fs.statSync(file).ino, inode);
    assert.equal((await api('', 'POST', data)).status, 409);
    assert.equal((await (await api('/' + name)).json()).content, edited);
    assert.equal((await api('', 'POST', { ...data, date: '2026-02-30' })).status, 400);
  });

  await t.test('rejects traversal, links, subfolders and Markdown', async () => {
    for (const name of ['post.md', 'images/nested.html', 'link.html', '..%2Foutside.html',
      '%2e%2e%5Coutside.html', '%252e%252e%252foutside.html', '%2Ftmp%2Fx.html',
      'a..b.html', 'a%00.html', 'bad%ZZ.html']) {
      for (const method of ['GET', 'PUT']) {
        const res = await api('/' + name, method, { content: '---\n---\nx' });
        assert.equal(res.status, 400, name);
      }
    }
    assert.equal(fs.readFileSync(path.join(root, 'outside.html'), 'utf8'), 'outside');
    assert.equal(fs.readFileSync(path.join(posts, 'post.md'), 'utf8'), 'markdown');
  });

  await t.test('reports missing posts and oversized requests', async () => {
    assert.equal((await api('/missing.html')).status, 404);
    assert.equal((await api('/missing.html', 'PUT', { content: '---\n---' })).status, 404);
    assert.equal((await api('', 'POST', { title: 'x'.repeat(2 ** 21) })).status, 413);
  });
});
