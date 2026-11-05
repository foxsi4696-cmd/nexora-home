const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PORT = 8092;
const ROOT = path.resolve(__dirname, '..');

const server = http.createServer((req, res) => {
  const filePath = path.join(ROOT, req.url === '/' ? 'index.html' : req.url);
  if (fs.existsSync(filePath)) {
    res.writeHead(200);
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end();
  }
});

server.listen(PORT, '127.0.0.1', async () => {
  const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
    ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_pwa_icon_' + Date.now());
  const edge = spawn(edgePath, [
    '--headless=new',
    '--remote-debugging-port=9249',
    `--user-data-dir=${tmpProfile}`,
    'about:blank'
  ]);

  try {
    let tabs = null;
    for (let i = 0; i < 20; i++) {
      try {
        const res = await fetch('http://127.0.0.1:9249/json');
        tabs = await res.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 200));
      }
    }
    const tab = tabs.find(t => t.type === 'page');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            if (msg.error) reject(new Error(JSON.stringify(msg.error)));
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send('Runtime.enable');

    const htmlContent = `
      <!DOCTYPE html>
      <html><body><canvas id="c"></canvas></body></html>
    `;
    await send('Page.enable');
    await send('Page.navigate', { url: 'data:text/html,' + encodeURIComponent(htmlContent) });
    await new Promise(r => setTimeout(r, 300));

    async function renderIcon(size, isMaskable) {
      const res = await send('Runtime.evaluate', {
        expression: `
          (() => {
            const canvas = document.getElementById('c');
            canvas.width = ${size};
            canvas.height = ${size};
            const ctx = canvas.getContext('2d');
            
            // Background
            ctx.fillStyle = '#1A1B1E';
            if (${isMaskable}) {
              ctx.fillRect(0, 0, ${size}, ${size});
            } else {
              ctx.beginPath();
              ctx.roundRect(0, 0, ${size}, ${size}, ${size * 0.18});
              ctx.fill();
            }

            // Outer border
            ctx.strokeStyle = 'rgba(212, 175, 55, 0.4)';
            ctx.lineWidth = ${Math.max(2, size * 0.02)};
            if (!${isMaskable}) {
              ctx.stroke();
            }

            // House contour
            ctx.save();
            ctx.scale(${size / 100}, ${size / 100});
            ctx.lineWidth = 4;
            ctx.strokeStyle = '#EDE5D6';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(22, 45);
            ctx.lineTo(50, 22);
            ctx.lineTo(78, 45);
            ctx.lineTo(78, 78);
            ctx.lineTo(22, 78);
            ctx.closePath();
            ctx.stroke();

            // Minimalist N monogram
            ctx.strokeStyle = '#D4AF37';
            ctx.lineWidth = 4.5;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(38, 68);
            ctx.lineTo(38, 46);
            ctx.lineTo(62, 68);
            ctx.lineTo(62, 46);
            ctx.stroke();

            ctx.restore();

            return canvas.toDataURL('image/png');
          })()
        `,
        returnByValue: true
      });
      return res.result.value;
    }

    const icon192 = await renderIcon(192, false);
    const icon512 = await renderIcon(512, false);
    const iconMaskable = await renderIcon(512, true);

    function saveBase64(dataUrl, destPath) {
      const base64Data = dataUrl.replace(/^data:image\/png;base64,/, '');
      fs.writeFileSync(destPath, Buffer.from(base64Data, 'base64'));
    }

    saveBase64(icon192, path.join(ROOT, 'assets', 'icon-192.png'));
    saveBase64(icon512, path.join(ROOT, 'assets', 'icon-512.png'));
    saveBase64(iconMaskable, path.join(ROOT, 'assets', 'icon-maskable.png'));
    console.log('Icons generated successfully: icon-192.png, icon-512.png, icon-maskable.png');

    ws.close();
  } finally {
    edge.kill('SIGKILL');
    server.close();
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch (e) {}
  }
});
