(function (root) {
  function stripFrontMatter(text) {
    return text.replace(/^---\r?\n(?:[^\n]*\n)*?---(?:\r?\n|$)/, '');
  }

  if (typeof module === 'object' && module.exports) module.exports = { stripFrontMatter };
  else root.stripFrontMatter = stripFrontMatter;
})(globalThis);
