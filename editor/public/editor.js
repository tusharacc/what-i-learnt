const $ = selector => document.querySelector(selector);
const source = $('#source');
const save = $('#save');
const dialog = $('dialog');
const form = $('form');
let current, original, previewTimer, toastTimer;
let busy = false;

async function api(method, name, data) {
  const response = await fetch('/api/posts' + (name ? '/' + encodeURIComponent(name) : ''), {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function dirty() {
  return Boolean(current && source.value !== original);
}

function update() {
  source.disabled = !current;
  source.readOnly = busy;
  save.disabled = busy || !dirty();
  $('#new').disabled = form.querySelector('[type=submit]').disabled = busy;
  $('#status').textContent = dirty() ? '● Unsaved' : current ? 'Saved' : '';
  $('#status').classList.toggle('dirty', dirty());
}

async function run(action) {
  if (busy) return;
  busy = true;
  closeMenu();
  update();
  try {
    await action();
  } catch (error) {
    const alert = dialog.open ? $('form [role=alert]') : $('#toast');
    alert.textContent = error.message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => alert.textContent = '', 5000);
  } finally {
    busy = false;
    update();
  }
}

function escapeHTML(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function postHeader(meta) {
  if (/^hide_post_header:[ \t]*true\s*$/m.test(meta)) return '';
  let title = meta.match(/^title:[ \t]*(.*)$/m)?.[1].trim() || '';
  if (title.startsWith('"')) {
    try { title = JSON.parse(title); } catch { /* Incomplete title while typing. */ }
  } else {
    title = title.replace(/^'(.*)'$/, '$1').replaceAll("''", "'");
  }
  const date = meta.match(/^date:[ \t]*['"]?(\d{4}-\d\d-\d\d)/m)?.[1] || current?.slice(0, 10);
  const month = date && Number.isFinite(Date.parse(date))
    ? new Date(date).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  return `<header class="post-header">
    <h1 class="post-title">${escapeHTML(title)}</h1>
    <div class="post-meta-line">
      <span>Tushar Saurabh</span>
      <span class="dot">·</span>
      <time datetime="${escapeHTML(date || '')}">${month}</time>
    </div>
  </header>`;
}

function preview() {
  const body = stripFrontMatter(source.value);
  const meta = source.value.slice(0, source.value.length - body.length);
  $('iframe').srcdoc = `<base href="${location.origin}/"><link rel="stylesheet" href="/assets/post.css">
    <style>html { background: var(--bg); color-scheme: dark }</style>
    <div class="post-wrapper">${postHeader(meta)}${body}</div>`;
}

const menu = $('#ctxmenu');
const picker = $('#image');

function insert({ value, selStart, selEnd }) {
  source.value = value;
  source.focus();
  source.setSelectionRange(selStart, selEnd);
  update();
  preview();
}

function addMenuItem(label, pick) {
  const li = document.createElement('li');
  li.setAttribute('role', 'none');
  const button = document.createElement('button');
  button.setAttribute('role', 'menuitem');
  button.textContent = label;
  button.onclick = () => {
    menu.hidden = true;
    if (!busy && current) pick();
  };
  li.append(button);
  menu.append(li);
}

for (const item of snippets.items) {
  addMenuItem(item.label, () => insert(snippets.apply(source.value, source.selectionStart, source.selectionEnd, item)));
}
addMenuItem('Insert image…', () => picker.click());

picker.onchange = () => {
  const file = picker.files[0];
  picker.value = '';
  if (!file || !current) return;
  const start = source.selectionStart;
  const end = source.selectionEnd;
  run(async () => {
    const response = await fetch('/api/images?name=' + encodeURIComponent(file.name), {
      method: 'POST', headers: { 'Content-Type': file.type }, body: file
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    const alt = escapeHTML(file.name.replace(/\.[^.]+$/, ''));
    const before = source.value.slice(0, start) + `<img src="${result.path}" alt="`;
    insert({ value: before + alt + '">' + source.value.slice(end),
      selStart: before.length, selEnd: before.length + alt.length });
  });
};

source.onmousedown = event => {
  if (event.button === 2 && current && !busy) {
    event.preventDefault();
    source.focus();
  }
};

source.oncontextmenu = event => {
  if (!current || busy) return;
  event.preventDefault();
  menu.hidden = false;
  menu.style.left = Math.max(0, Math.min(event.clientX, innerWidth - menu.offsetWidth)) + 'px';
  menu.style.top = Math.max(0, Math.min(event.clientY, innerHeight - menu.offsetHeight)) + 'px';
};

function closeMenu() {
  menu.hidden = true;
}

menu.onmousedown = event => event.preventDefault();
document.addEventListener('mousedown', event => {
  if (!menu.contains(event.target)) closeMenu();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeMenu();
});
window.addEventListener('blur', closeMenu);
source.addEventListener('blur', closeMenu);
window.addEventListener('scroll', event => {
  if (event.target !== menu) closeMenu();
}, true);

function openPost({ name, content }) {
  if (!current) setInterval(() => {
    if (!busy && !dialog.open && dirty()) save.click();
  }, 60000);
  current = name;
  source.value = content;
  original = source.value;
  for (const button of $('nav').children) {
    button.setAttribute('aria-current', button.textContent === name);
  }
  preview();
}

function canSwitch() {
  return !dirty() || confirm('Discard unsaved changes?');
}

function addPost(name, first = false) {
  const button = document.createElement('button');
  button.textContent = name;
  button.onclick = () => {
    if (name !== current && canSwitch()) run(async () => openPost(await api('GET', name)));
  };
  if (first) $('nav').prepend(button);
  else $('nav').append(button);
}

source.oninput = () => {
  update();
  clearTimeout(previewTimer);
  previewTimer = setTimeout(preview, 180);
};
save.onclick = () => run(async () => {
  const content = source.value;
  await api('PUT', current, { content });
  original = content;
});
document.onkeydown = event => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    if (!dialog.open) save.click();
  }
};
window.onbeforeunload = event => {
  if (dirty()) {
    event.preventDefault();
    event.returnValue = true;
  }
};

$('#new').onclick = () => {
  form.reset();
  $('form [role=alert]').textContent = '';
  const now = new Date();
  form.elements.date.valueAsNumber = now.getTime() - now.getTimezoneOffset() * 60000;
  dialog.showModal();
};
$('#cancel').onclick = () => dialog.close();
form.onsubmit = event => {
  event.preventDefault();
  if (!canSwitch()) return;
  run(async () => {
    const post = await api('POST', null, Object.fromEntries(new FormData(form)));
    dialog.close();
    addPost(post.name, true);
    openPost(post);
  });
};

run(async () => {
  const names = await api('GET');
  for (const name of names) addPost(name);
  if (names.length) openPost(await api('GET', names[0]));
});
