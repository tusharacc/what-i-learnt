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

test('preview uses a dark background before and after post styles load', () => {
  const css = fs.readFileSync(path.resolve(__dirname, '../public/editor.css'), 'utf8');
  const frame = css.match(/^iframe\s*\{([^}]*)\}/m)[1];
  assert.match(frame, /background:\s*#0d1117/);
  assert.match(frame, /color-scheme:\s*dark/);

  const editor = fs.readFileSync(path.resolve(__dirname, '../public/editor.js'), 'utf8');
  const preview = editor.match(/\.srcdoc\s*=\s*`([^`]*)`/)[1];
  assert.match(preview, /html\s*\{[^}]*background:\s*var\(--bg\)/);
  assert.match(preview, /color-scheme:\s*dark/);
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
  const assets = path.join(root, 'assets');
  fs.mkdirSync(assets);
  fs.copyFileSync(path.resolve(__dirname, '../../assets/post.css'), path.join(assets, 'post.css'));
  fs.writeFileSync(path.join(assets, 'main.scss'), 'private');
  fs.symlinkSync('../outside.html', path.join(assets, 'link.png'));
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const upload = (name, body = png, type = 'image/png', headers = {}) =>
    fetch(base + '/api/images?name=' + encodeURIComponent(name), {
      method: 'POST', body, headers: { 'Content-Type': type, ...headers }
    });

  await t.test('confines assets and checks request origin before uploads and reads', async () => {
    const css = await fetch(base + '/assets/post.css');
    assert.equal(css.headers.get('content-type'), 'text/css');
    assert.equal(await css.text(), fs.readFileSync(path.join(assets, 'post.css'), 'utf8'));
    for (const name of ['main.scss', 'link.png', '..%2Fpost.css', 'sub%5Cpost.css', 'sub%2F..%2Fpost.css']) {
      assert.equal((await fetch(base + '/assets/' + name)).status, 404);
    }
    const headers = { Origin: 'https://example.org' };
    assert.equal((await fetch(base + '/assets/post.css', { headers })).status, 403);
    assert.equal((await upload('remote.png', png, 'image/png', headers)).status, 403);
    for (const [url, method] of [['/assets/post.css', 'GET'], ['/api/images?name=x.png', 'POST']]) {
      const status = await new Promise((resolve, reject) => {
        const request = require('node:http').request(base + url, {
          method, headers: { Host: 'example.org' }
        }, response => {
          response.resume();
          resolve(response.statusCode);
        });
        request.on('error', reject);
        request.end();
      });
      assert.equal(status, 403);
    }
  });

  await t.test('sanitizes names, preserves bytes and never overwrites', async () => {
    const response = await upload('._My  Photo.PNG');
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { path: '/assets/my-photo.png' });
    assert.equal((await upload('my-photo.png', Buffer.concat([png, png]))).status, 409);
    assert.equal((await upload('link.png')).status, 409);
    const image = await fetch(base + '/assets/my-photo.png');
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  });

  await t.test('checks image signatures, extensions and 5 MiB limit', async () => {
    for (const [ext, type, bytes] of [
      ['jpg', 'image/jpeg', '\xff\xd8\xff'], ['jpeg', 'image/jpeg', '\xff\xd8\xff'],
      ['gif', 'image/gif', 'GIF89a'], ['webp', 'image/webp', 'RIFF0000WEBP'],
      ['svg', 'image/svg+xml', '<?xml version="1.0"?><svg/>']
    ]) {
      const name = 'image.' + ext;
      assert.equal((await upload(name, png, type)).status, 400);
      assert.equal((await upload(name, Buffer.from(bytes, 'latin1'), type)).status, 201);
      assert.equal((await fetch(base + '/assets/' + name)).headers.get('content-type'), type);
    }
    for (const name of ['', '../x.png', 'sub/x.png', 'sub\\x.png', 'x\0.png', 'x.html', 'x.jpg']) {
      assert.equal((await upload(name)).status, 400, name);
    }
    assert.equal((await upload('bad.png', png, 'text/plain')).status, 400);
    assert.equal((await upload('bad.png', 'invalid')).status, 400);
    const limit = 5 * 1024 * 1024;
    assert.equal((await upload('large.png', Buffer.concat([png], limit + 1))).status, 413);
    assert.equal((await upload('large.png', Buffer.concat([png], limit))).status, 201);
  });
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

test('snippets wrap raw HTML or select placeholders using only shared styles', () => {
  const { items, apply } = require('../public/snippets');
  const css = fs.readFileSync(path.resolve(__dirname, '../../assets/post.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const expected = {
    Title: '<h1>$</h1>', Subtitle: '<p class="subtitle">$</p>',
    Bold: '<strong>$</strong>', Italics: '<em>$</em>',
    Callout: '<div class="callout"><div class="callout-title">Note</div>$</div>',
    'Code block': '<pre><code>$</code></pre>'
  };
  for (const [label, template] of Object.entries(expected)) {
    const item = items.find(item => item.label === label);
    assert.ok(item?.placeholder);
    for (const selection of ['<i>x</i>', '']) {
      const result = apply('a' + selection + 'b', 1, 1 + selection.length, item);
      const text = selection || item.placeholder;
      assert.equal(result.value, 'a' + template.replace('$', text) + 'b');
      assert.equal(result.value.slice(result.selStart, result.selEnd), text);
      for (const [, name] of result.value.matchAll(/class="([^"]+)"/g)) {
        assert.match(css, new RegExp('\\.' + name + '\\b'));
      }
    }
  }
});
