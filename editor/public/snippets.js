(function (root) {
  const items = [
    { label: 'Title', tag: 'h1', placeholder: 'Title' },
    { label: 'Subtitle', tag: 'p', className: 'subtitle', placeholder: 'Subtitle' },
    { label: 'Bold', tag: 'strong', placeholder: 'Bold text' },
    { label: 'Italics', tag: 'em', placeholder: 'Italic text' },
    { label: 'Callout', tag: 'div', className: 'callout', placeholder: 'Note text',
      prefix: '<div class="callout-title">Note</div>' },
    { label: 'Code block', tag: 'pre', placeholder: 'Code', prefix: '<code>', suffix: '</code>' }
  ];

  function apply(value, start, end, item) {
    const attr = item.className ? ` class="${item.className}"` : '';
    const before = value.slice(0, start) + `<${item.tag}${attr}>` + (item.prefix || '');
    const text = value.slice(start, end) || item.placeholder;
    const after = (item.suffix || '') + `</${item.tag}>` + value.slice(end);
    return { value: before + text + after, selStart: before.length, selEnd: before.length + text.length };
  }

  if (typeof module === 'object' && module.exports) module.exports = { items, apply };
  else root.snippets = { items, apply };
})(globalThis);
