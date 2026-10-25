const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8080;
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || 'localhost:8080'}`);
  let reqPath = decodeURI(reqUrl.pathname);
  if (reqPath === '/' || reqPath === '') reqPath = '/index.html';

  const filePath = path.join(__dirname, reqPath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found: ' + reqPath);
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('500 Server Error: ' + err.code);
      }
    } else {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache, no-store, must-revalidate'
      });

      if (reqPath === '/index.html') {
        let html = content.toString('utf8');
        const screen = reqUrl.searchParams.get('screen');
        if (screen && ['project', '3d', 'blueprints', 'catalog', 'materials', 'estimate'].includes(screen)) {
          // Deactivate default 3D
          html = html.replace('<section class="screen-panel active" id="screen-view-3d">', '<section class="screen-panel" id="screen-view-3d">');
          html = html.replace('<button class="rail-btn active" id="rail-btn-3d"', '<button class="rail-btn" id="rail-btn-3d"');

          // Activate requested screen
          html = html.replace(`<section class="screen-panel" id="screen-view-${screen}">`, `<section class="screen-panel active" id="screen-view-${screen}">`);
          html = html.replace(`<button class="rail-btn" id="rail-btn-${screen}"`, `<button class="rail-btn active" id="rail-btn-${screen}"`);

          if (screen !== '3d') {
            html = html.replace('class="inspector-dock" id="inspector-dock"', 'class="inspector-dock" id="inspector-dock" style="display:none;"');
          }
        }
        res.end(html);
      } else {
        res.end(content);
      }
    }
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`NEXORA HOME server running at http://localhost:${PORT}/`);
});
