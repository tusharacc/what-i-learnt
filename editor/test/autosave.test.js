const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { setImmediate } = require('node:timers/promises');

test('editor saves only pending changes every minute through the manual save path', async () => {
  const elements = {};
  function element() {
    return {
      children: [], classList: { toggle() {} },
      append(child) { this.children.push(child); },
      click() { if (!this.disabled) this.onclick(); },
      querySelector, setAttribute() {}, addEventListener() {}, focus() {}, setSelectionRange() {}
    };
  }
  function querySelector(selector) {
    return elements[selector] ??= element();
  }
  const document = element();
  document.createElement = element;
  const writes = [];
  let tick, fail = false;
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../public/editor.js'), 'utf8'), {
    document, window: element(), location: {}, snippets: { items: [] },
    stripFrontMatter: text => text, setTimeout() {}, clearTimeout() {},
    setInterval(callback, delay) {
      assert.equal(delay, 60000);
      tick = callback;
    },
    async fetch(url, { method, body }) {
      if (method === 'PUT') {
        writes.push([url, JSON.parse(body).content]);
        if (fail) throw new Error('Offline');
      }
      return { ok: true, json: () => url === '/api/posts' ? ['post.html']
        : method === 'POST' ? { path: '/assets/a.png' } : { name: 'post.html', content: 'initial' } };
    }
  });
  await setImmediate();
  const source = elements['#source'];
  const save = elements['#save'];
  function edit(text) {
    source.value = text;
    source.oninput();
  }
  tick();
  edit('draft');
  edit('initial');
  tick();
  edit('latest');
  elements.dialog.open = true;
  tick();
  assert.equal(writes.length, 0);
  elements.dialog.open = false;
  tick();
  tick();
  await setImmediate();
  tick();
  assert.deepEqual(writes, [['/api/posts/post.html', 'latest']]);
  assert.equal(save.disabled, true);
  assert.equal(elements['#status'].textContent, 'Saved');

  fail = true;
  edit('retry');
  tick();
  await setImmediate();
  assert.equal(elements['#toast'].textContent, 'Offline');
  assert.equal(source.value, 'retry');
  assert.equal(save.disabled, false);
  assert.match(elements['#status'].textContent, /Unsaved/);
  fail = false;
  tick();
  await setImmediate();
  assert.equal(writes.length, 3);
  assert.equal(save.disabled, true);

  edit('image');
  const picker = elements['#image'];
  picker.files = [{ name: 'a.png' }];
  source.selectionStart = source.selectionEnd = source.value.length;
  picker.onchange();
  tick();
  await setImmediate();
  assert.equal(writes.length, 3);
  tick();
  await setImmediate();
  assert.equal(writes[3][1], 'image<img src="/assets/a.png" alt="a">');

  for (const key of ['ctrlKey', 'metaKey']) {
    edit(key);
    document.onkeydown({ key: 's', [key]: true, preventDefault() {} });
    tick();
    await setImmediate();
    assert.equal(writes.at(-1)[1], key);
  }
  assert.equal(writes.length, 6);
});
