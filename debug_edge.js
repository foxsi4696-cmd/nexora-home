const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const edge = spawn(edgePath, [
  '--headless',
  '--remote-debugging-port=9222',
  '--disable-gpu',
  '--window-size=1600,1000',
  'http://127.0.0.1:8080/?screen=3d'
]);

setTimeout(async () => {
  try {
    const listRes = await fetch('http://127.0.0.1:9222/json');
    const tabs = await listRes.json();
    console.log('Tabs:', tabs.map(t => ({ id: t.id, url: t.url, title: t.title })));

    const tab = tabs.find(t => t.url.includes('screen=3d')) || tabs[0];
    if (tab && tab.webSocketDebuggerUrl) {
      console.log('Connecting to WebSocket:', tab.webSocketDebuggerUrl);
      const ws = new WebSocket(tab.webSocketDebuggerUrl);

      ws.onopen = () => {
        // Enable Console and Runtime
        ws.send(JSON.stringify({ id: 1, method: 'Console.enable' }));
        ws.send(JSON.stringify({ id: 2, method: 'Runtime.enable' }));

        // Evaluate getCssColor, canvas size, scene background, errors
        setTimeout(() => {
          ws.send(JSON.stringify({
            id: 3,
            method: 'Runtime.evaluate',
            params: {
              expression: `({
                bgVar: getCssColor('--bg'),
                surfaceVar: getCssColor('--bg-surface'),
                oakVar: getCssColor('--col-oak'),
                canvas: {
                  width: document.querySelector('canvas')?.width,
                  height: document.querySelector('canvas')?.height,
                  styleWidth: document.querySelector('canvas')?.style.width,
                  styleHeight: document.querySelector('canvas')?.style.height
                },
                viewportDim: {
                  w: document.getElementById('canvas-viewport')?.clientWidth,
                  h: document.getElementById('canvas-viewport')?.clientHeight
                },
                sceneBg: scene?.background?.getHexString(),
                ambientCol: ambientLight?.color?.getHexString(),
                sunCol: sunLight?.color?.getHexString()
              })`,
              returnByValue: true
            }
          }));
        }, 1000);
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.method === 'Console.messageAdded' || msg.method === 'Runtime.consoleAPICalled') {
          console.log('[BROWSER CONSOLE]', JSON.stringify(msg.params));
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          console.error('[BROWSER EXCEPTION]', JSON.stringify(msg.params));
        }
        if (msg.id === 3) {
          console.log('[PAGE DIAGNOSTICS RESULT]:', JSON.stringify(msg.result, null, 2));
          edge.kill();
          process.exit(0);
        }
      };
    }
  } catch (err) {
    console.error('Debug error:', err.message);
    edge.kill();
    process.exit(1);
  }
}, 2000);
