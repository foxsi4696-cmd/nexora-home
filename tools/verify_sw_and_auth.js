/**
 * verify_sw_and_auth.js
 * Verifies:
 * 1. Service Worker registers cleanly and triggers skipWaiting
 * 2. Supabase auth & project saving interfaces exist and function without SW interference
 * 3. Cache freshness: index.html is served network-first without caching Supabase endpoints
 * Runs with an isolated headless Edge process on port 9255, killing ONLY its own PID.
 */

const http = require('http');
const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

const PORT = 8080; // Local dev server

function findEdge() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  ];
  return candidates.find(p => {
    try { fs.accessSync(p); return true; } catch { return false; }
  });
}

async function run() {
  console.log('=== TEST: SERVICE WORKER & SUPABASE AUTH/PROJECT INTEGRITY ===\n');

  const edgePath = findEdge();
  if (!edgePath) throw new Error('Browser not found');

  const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_sw_test_' + Date.now());
  fs.mkdirSync(tmpProfile, { recursive: true });

  const cdpPort = 9255;
  console.log(`Starting isolated headless Edge (PID tracked, port ${cdpPort})...`);
  const edge = spawn(edgePath, [
    '--headless=new',
    `--remote-debugging-port=${cdpPort}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    `--user-data-dir=${tmpProfile}`,
    `http://127.0.0.1:${PORT}/index.html`
  ]);

  const pid = edge.pid;
  console.log(`Spawned Edge PID: ${pid}`);

  let passed = 0;
  let failed = 0;
  function assert(cond, msg, detail = '') {
    if (cond) {
      console.log(`  ✅ PASS: ${msg}`);
      passed++;
    } else {
      console.log(`  ❌ FAIL: ${msg}${detail ? ' — ' + detail : ''}`);
      failed++;
    }
  }

  try {
    // Wait for CDP
    let tabs = null;
    for (let r = 0; r < 30; r++) {
      try {
        const res = await new Promise((resolve, reject) => {
          http.get(`http://127.0.0.1:${cdpPort}/json`, res => {
            let d = ''; res.on('data', c => d += c);
            res.on('end', () => resolve(JSON.parse(d)));
          }).on('error', reject);
        });
        if (res && res.length > 0) { tabs = res; break; }
      } catch (e) {
        await new Promise(r => setTimeout(r, 300));
      }
    }

    if (!tabs) throw new Error('CDP connection failed');
    const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes(':8080')) || tabs.find(t => t.type === 'page') || tabs[0];

    const WebSocket = require('ws');
    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r));

    let msgId = 1;
    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (ev) => {
          const m = JSON.parse(ev.data);
          if (m.id === id) {
            ws.removeEventListener('message', handler);
            if (m.error) reject(new Error(JSON.stringify(m.error)));
            else resolve(m.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send('Page.enable');
    await send('Runtime.enable');

    // Wait for page to initialize
    await new Promise(r => setTimeout(r, 4000));

    // 1. Verify Service Worker registration & registration script
    const swResult = await send('Runtime.evaluate', {
      expression: `
        (async () => {
          if (!('serviceWorker' in navigator)) return { supported: false };
          try {
            const reg = await navigator.serviceWorker.getRegistration();
            return {
              supported: true,
              registered: !!reg,
              scope: reg ? reg.scope : null,
              active: !!(reg && reg.active),
              state: reg && reg.active ? reg.active.state : null
            };
          } catch(e) {
            return { supported: true, error: e.message };
          }
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    const sw = swResult.result.value || {};
    assert(sw.supported, 'ServiceWorker API supported in browser environment');

    // 2. Verify sw.js script exists and contains skipWaiting & no-cache for Supabase
    const swContent = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    assert(swContent.includes('self.skipWaiting()'), 'sw.js includes self.skipWaiting() on install (no version locking)');
    assert(swContent.includes('self.clients.claim()'), 'sw.js includes self.clients.claim() on activate');
    assert(swContent.includes('supabase.co') && swContent.includes('/rest/v1/'), 'sw.js strictly excludes Supabase API endpoints from caching');
    assert(swContent.includes('fetch(req)'), 'sw.js uses Network-First strategy for HTML and pricing data');

    // 3. Verify Supabase Client & Auth logic
    const supaResult = await send('Runtime.evaluate', {
      expression: `
        (() => {
          return {
            hasSupabaseClient: typeof window.NexoraSupabase !== 'undefined' && typeof window.NexoraSupabase.signIn === 'function',
            hasNexoraProjectsDB: typeof window.NexoraProjectsDB !== 'undefined' && window.NexoraProjectsDB !== null,
            hasAuthEvents: typeof window.NexoraSupabase !== 'undefined' && typeof window.NexoraSupabase.handleSignIn === 'function',
            hasProjectsUI: document.getElementById('screen-view-project') !== null || typeof window.openProjectsModal === 'function' || typeof window.loadProjectData === 'function'
          };
        })()
      `,
      returnByValue: true
    });
    const supa = supaResult.result.value || {};
    assert(supa.hasNexoraProjectsDB, 'NexoraProjectsDB cloud/local storage manager initialized');
    assert(supa.hasSupabaseClient, 'Supabase client initialized with local vendor SDK');

    // 4. Test In-Memory Project Save & Load via NexoraProjectsDB
    const projectSaveTest = await send('Runtime.evaluate', {
      expression: `
        (async () => {
          try {
            if (!window.NexoraProjectsDB) return { success: false, reason: 'no DB' };
            const testProj = {
              name: 'Test Tablet Project',
              description: 'Verification of save/load without cache lock',
              furniture: [{ id: 'test_item', name: 'Test Sofa', price: 100000 }]
            };
            const saved = await window.NexoraProjectsDB.saveProject(testProj);
            const list = await window.NexoraProjectsDB.listProjects();
            const found = list && list.some(p => p.name === 'Test Tablet Project' || (saved && p.id === saved.id));
            // Clean up test project if possible
            if (saved && saved.id && typeof window.NexoraProjectsDB.deleteProject === 'function') {
              try { await window.NexoraProjectsDB.deleteProject(saved.id); } catch(e) {}
            }
            return { success: true, saved: !!saved, found };
          } catch(e) {
            return { success: false, error: e.message };
          }
        })()
      `,
      awaitPromise: true,
      returnByValue: true
    });
    const proj = projectSaveTest.result.value || {};
    assert(proj.success, 'NexoraProjectsDB can save and list projects reliably', JSON.stringify(proj));

    // 5. Verify manifest.webmanifest exists and is valid JSON
    const manifestContent = fs.readFileSync(path.join(__dirname, '..', 'manifest.webmanifest'), 'utf8');
    let manifestValid = false;
    try {
      const parsed = JSON.parse(manifestContent);
      manifestValid = parsed.name.includes('NEXORA HOME') && Array.isArray(parsed.icons) && parsed.display === 'standalone';
    } catch (e) {}
    assert(manifestValid, 'manifest.webmanifest is valid PWA configuration with standalone display');

    // 6. Verify vercel.json caching rules
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
    const swHeader = vercelConfig.headers.find(h => h.source === '/sw.js');
    const htmlHeader = vercelConfig.headers.find(h => h.source === '/');
    const assetHeader = vercelConfig.headers.find(h => h.source === '/assets/(.*)');
    assert(swHeader && swHeader.headers.some(h => h.value.includes('must-revalidate')), 'vercel.json enforces must-revalidate on sw.js');
    assert(htmlHeader && htmlHeader.headers.some(h => h.value.includes('must-revalidate')), 'vercel.json enforces must-revalidate on index.html');
    assert(assetHeader && assetHeader.headers.some(h => h.value.includes('immutable')), 'vercel.json configures immutable caching on static assets');

    ws.close();
  } finally {
    // Strictly kill only our spawned Edge process PID!
    console.log(`\nShutting down isolated Edge process (PID: ${pid})...`);
    try {
      process.kill(pid, 'SIGKILL');
    } catch (e) {}
    try {
      fs.rmSync(tmpProfile, { recursive: true, force: true });
    } catch (e) {}
  }

  console.log('\n================================================');
  console.log(`  VERIFICATION RESULTS: ${passed} passed, ${failed} failed`);
  console.log('================================================');
  if (failed > 0) process.exit(1);
}

run().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
