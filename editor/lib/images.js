const fs = require('node:fs');
const path = require('node:path');

const assetsDir = path.resolve(__dirname, '../../assets');
const imageLimit = 5 * 1024 * 1024;
const imageTypes = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml'
};

function matches(type, buffer) {
  const header = buffer.toString('latin1', 0, 12);
  switch (type) {
    case 'image/png': return header.startsWith('\x89PNG\r\n\x1a\n');
    case 'image/jpeg': return header.startsWith('\xff\xd8\xff');
    case 'image/gif': return /^GIF8[79]a/.test(header);
    case 'image/webp': return header.startsWith('RIFF') && header.slice(8) === 'WEBP';
    case 'image/svg+xml':
      return /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg(?=[\s/>])/u.test(buffer.toString('utf8', 0, 4096));
    default: return false;
  }
}

function saveImage(name, buffer, contentType) {
  if (!name || name.includes('..') || /[\\/\0]/.test(name)) throw new Error('Invalid image name');
  // Jekyll skips files beginning with a dot or underscore.
  const file = path.basename(name).toLowerCase().replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-').replace(/^[._]+/, '');
  const type = imageTypes[path.extname(file)];
  if (buffer.length > imageLimit) throw Object.assign(new Error('Image exceeds 5 MiB'), { status: 413 });
  if (!type || (contentType && contentType !== type) || !matches(type, buffer)) {
    throw new Error('Unsupported image or content does not match extension');
  }
  const target = path.resolve(assetsDir, file);
  if (path.dirname(target) !== assetsDir) throw new Error('Invalid image path');
  let fd;
  try {
    fd = fs.openSync(target, 'wx');
  } catch (error) {
    if (error.code === 'EEXIST') {
      throw Object.assign(new Error('Image already exists. Rename it and try again.'), { status: 409 });
    }
    throw error;
  }
  try {
    fs.writeFileSync(fd, buffer);
  } finally {
    fs.closeSync(fd);
  }
  return { path: '/assets/' + file };
}

module.exports = { assetsDir, imageTypes, imageLimit, saveImage };
