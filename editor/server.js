const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { listPosts, readPost, savePost, createPost } = require('./lib/posts');
const { assetsDir, imageTypes, imageLimit, saveImage } = require('./lib/images');

const assetTypes = { ...imageTypes, '.css': 'text/css' };
const publicDir = path.join(__dirname, 'public');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const limit = 2 * 1024 * 1024;

async function rawBody(req, maxSize, message) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxSize) throw Object.assign(new Error(message), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function body(req) {
  const bytes = await rawBody(req, limit, 'Post exceeds 2 MiB');
  try {
    return JSON.parse(bytes.toString());
  } catch {
    throw new Error('Invalid JSON');
  }
}

function createServer() {
  return http.createServer(async (req, res) => {
    function json(status, data) {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    }

    try {
      const host = req.headers.host;
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
          (req.headers.origin && req.headers.origin !== 'http://' + host)) {
        return json(403, { error: 'Local requests only' });
      }
      const url = decodeURIComponent(req.url.split('?')[0]);
      if (url === '/api/images' && req.method === 'POST') {
        const name = new URL(req.url, 'http://localhost').searchParams.get('name');
        const type = (req.headers['content-type'] || '').split(';')[0].toLowerCase();
        if (!Object.values(imageTypes).includes(type)) throw new Error('Expected an image');
        const bytes = await rawBody(req, imageLimit, 'Image exceeds 5 MiB');
        return json(201, saveImage(name, bytes, type));
      }
      if (url.startsWith('/assets/') && req.method === 'GET') {
        const name = url.slice('/assets/'.length);
        const file = path.resolve(assetsDir, name);
        const type = assetTypes[path.extname(name).toLowerCase()];
        if (!type || name.includes('..') || /[\\/\0]/.test(name) ||
            path.dirname(file) !== assetsDir || !fs.lstatSync(file).isFile()) {
          return json(404, { error: 'Asset not found' });
        }
        const data = fs.readFileSync(file);
        res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': 'sandbox' });
        return res.end(data);
      }
      if (url === '/api/posts') {
        if (req.method === 'GET') return json(200, listPosts());
        if (req.method === 'POST') return json(201, createPost(await body(req)));
      } else if (url.startsWith('/api/posts/')) {
        const name = url.slice('/api/posts/'.length);
        if (req.method === 'GET') return json(200, { name, content: readPost(name) });
        if (req.method === 'PUT') {
          savePost(name, (await body(req)).content);
          return json(200, { name });
        }
      } else if (req.method === 'GET') {
        const file = path.resolve(publicDir, url === '/' ? 'index.html' : url.slice(1));
        const type = types[path.extname(file)];
        if (type && path.dirname(file) === publicDir && fs.lstatSync(file).isFile()) {
          const data = fs.readFileSync(file);
          res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
          return res.end(data);
        }
      }
      json(404, { error: 'Not found' });
    } catch (error) {
      if (error.code === 'ENOENT') return json(404, { error: 'File not found' });
      if (error.code === 'EEXIST') return json(409, { error: 'Post already exists' });
      if (error.code) return json(500, { error: 'File operation failed' });
      json(error.status || 400, { error: error.message });
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 4001);
  createServer().listen(port, '127.0.0.1', () => console.log('Editor at http://localhost:' + port));
}

module.exports = { createServer };
