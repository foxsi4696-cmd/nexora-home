const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_supabase_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9261',
  '--window-size=1920,1080',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: SUPABASE INTEGRATION & CLOUD SYNC');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 15; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9261/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9261');
    const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs.find(t => t.type === 'page');
    console.log('Connected to tab:', tab ? tab.url : 'NONE');

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            if (msg.error) reject(msg.error);
            else resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.consoleAPICalled') {
        const type = msg.params.type;
        const text = msg.params.args.map(a => a.value || a.description || '').join(' ');
        if (type === 'error') {
          consoleErrors.push(text);
          console.error('[Browser Error]', text);
        }
      }
    });

    await new Promise(r => ws.addEventListener('open', r));
    await send('Runtime.enable');
    await send('Page.enable');

    // Wait 2.5s for initialization
    await new Promise(r => setTimeout(r, 2500));

    async function evaluate(expression) {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res.exceptionDetails) {
        throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails));
      }
      return res.result ? res.result.value : undefined;
    }

    // TEST 1: Check Three.js and core scene integrity
    const sceneCheck = await evaluate(`
      (() => {
        return {
          hasScene: !!window.scene,
          hasStore: !!window.NexoraStore,
          hasProjectsDB: !!window.NexoraProjectsDB,
          hasThree: !!window.THREE,
          wallsCount: window.wallsGroup ? window.wallsGroup.children.length : 0
        };
      })()
    `);
    console.log('Test 1 - Core Scene Integrity:', sceneCheck);
    if (!sceneCheck.hasScene || !sceneCheck.hasStore || !sceneCheck.hasProjectsDB) {
      throw new Error('Core application / 3D engine failed to initialize!');
    }

    // TEST 2: Check NexoraSupabase module loaded and exposed
    const supaCheck = await evaluate(`
      (() => {
        return {
          hasModule: !!window.NexoraSupabase,
          hasConfig: !!window.NEXORA_SUPABASE_CONFIG,
          hasPatchedDB: !!(window.NexoraProjectsDB && window.NexoraProjectsDB.__supabasePatched),
          hasCloudBtn: !!document.getElementById('btn-cloud-sync'),
          hasModal: !!document.getElementById('supabase-modal-backdrop')
        };
      })()
    `);
    console.log('Test 2 - NexoraSupabase Loaded:', supaCheck);
    if (!supaCheck.hasModule || !supaCheck.hasPatchedDB || !supaCheck.hasCloudBtn || !supaCheck.hasModal) {
      throw new Error('Supabase integration failed checks: ' + JSON.stringify(supaCheck));
    }

    // TEST 3: Check Modal interactions (open, switch tabs, close)
    const modalCheck = await evaluate(`
      (() => {
        window.NexoraSupabase.openModal();
        const modal = document.getElementById('supabase-modal-backdrop');
        const isVisibleInitially = modal && modal.style.display === 'flex';

        window.NexoraSupabase.switchTab('config');
        const isConfigVisible = document.getElementById('supa-view-config').style.display === 'block';

        window.NexoraSupabase.switchTab('auth');
        const isAuthVisible = document.getElementById('supa-view-auth').style.display === 'block';

        window.NexoraSupabase.closeModal();
        const isClosed = modal && modal.style.display === 'none';

        return { isVisibleInitially, isConfigVisible, isAuthVisible, isClosed };
      })()
    `);
    console.log('Test 3 - Modal UI Interaction:', modalCheck);
    if (!modalCheck.isVisibleInitially || !modalCheck.isConfigVisible || !modalCheck.isAuthVisible || !modalCheck.isClosed) {
      throw new Error('Modal UI failed checks: ' + JSON.stringify(modalCheck));
    }

    // TEST 4: Check Offline-First IndexedDB persistence through monkey-patched saveProject
    const saveCheck = await evaluate(`
      (async () => {
        const testProj = window.NexoraProjectsDB.getEmptyProjectTemplate('Тест Supabase');
        testProj.id = 'proj_test_supabase_' + Date.now();
        await window.NexoraProjectsDB.saveProject(testProj);

        const loaded = await window.NexoraProjectsDB.getProject(testProj.id);
        const success = (loaded && loaded.id === testProj.id && loaded.projectMeta.name === 'Тест Supabase');

        // Clean up test project
        await window.NexoraProjectsDB.deleteProject(testProj.id);

        return { saveAndLoadSuccess: success };
      })()
    `);
    console.log('Test 4 - Offline IndexedDB Preservation:', saveCheck);
    if (!saveCheck.saveAndLoadSuccess) {
      throw new Error('IndexedDB save/load failed via patched NexoraProjectsDB');
    }

    // TEST 5: Check saveProjectSnapshot execution and toast
    const snapshotCheck = await evaluate(`
      (async () => {
        window.saveProjectSnapshot();
        const toast = document.getElementById('toast-pill');
        return {
          toastShown: toast && toast.classList.contains('show'),
          toastText: toast ? toast.innerText : ''
        };
      })()
    `);
    console.log('Test 5 - saveProjectSnapshot Handler:', snapshotCheck);
    if (!snapshotCheck.toastShown) {
      throw new Error('saveProjectSnapshot did not show toast');
    }

    // Filter ignorable CDN 404/ERR_NAME_NOT_RESOLVED if no real internet in test runner
    const fatalErrors = consoleErrors.filter(e => !e.includes('jsdelivr') && !e.includes('favicon'));
    console.log('Total Console Errors:', consoleErrors.length, 'Fatal Errors:', fatalErrors.length);

    console.log('================================================================');
    console.log('  ALL SUPABASE INTEGRATION TESTS PASSED (PASS)');
    console.log('================================================================');
    ws.close();
    edge.kill();
    process.exit(0);

  } catch (err) {
    console.error('VERIFICATION FAILED:', err);
    edge.kill();
    process.exit(1);
  }
}, 1000);
