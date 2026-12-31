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

function preview() {
  $('iframe').srcdoc = stripFrontMatter(source.value);
}

function openPost({ name, content }) {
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
  await api('PUT', current, { content: source.value });
  original = source.value;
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
