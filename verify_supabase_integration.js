const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_supabase_v2_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9263',
  '--window-size=1920,1080',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    console.log('================================================================');
    console.log('  VERIFICATION: SUPABASE V2 SECURITY & MULTI-USER ISOLATION');
    console.log('================================================================');

    let tabs = null;
    for (let retry = 0; retry < 20; retry++) {
      try {
        const listRes = await fetch('http://127.0.0.1:9263/json');
        tabs = await listRes.json();
        if (tabs && tabs.length > 0) break;
      } catch (e) {
        await new Promise(r => setTimeout(r, 400));
      }
    }
    if (!tabs) throw new Error('Could not connect to Edge on port 9263');
    const tab = tabs.find(t => t.type === 'page' && t.url && t.url.includes('8080')) || tabs.find(t => t.type === 'page');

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
          console.error('[Console Error]', text);
        }
      }
    });

    await new Promise(r => ws.addEventListener('open', r));
    await send('Runtime.enable');
    await send('Page.enable');

    async function evaluate(expression) {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (res.exceptionDetails) {
        throw new Error('Eval error: ' + JSON.stringify(res.exceptionDetails));
      }
      return res.result ? res.result.value : undefined;
    }

    // Wait until scene is loaded
    for (let i = 0; i < 30; i++) {
      const ready = await evaluate(`!!(window.scene && window.wallsGroup && window.wallsGroup.children.length > 0)`);
      if (ready) break;
      await new Promise(r => setTimeout(r, 300));
    }

    // 1. Core Scene Check
    const sceneCheck = await evaluate(`
      (() => ({
        hasScene: !!window.scene,
        hasStore: !!window.NexoraStore,
        hasProjectsDB: !!window.NexoraProjectsDB,
        wallsCount: window.wallsGroup ? window.wallsGroup.children.length : 0
      }))()
    `);
    console.log('Test 1 - Scene Integrity:', sceneCheck);
    if (!sceneCheck.hasScene || sceneCheck.wallsCount === 0) throw new Error('Scene broken');

    // 2. Strict User Isolation in IndexedDB
    const isolationCheck = await evaluate(`
      (async () => {
        // Create project for User A
        const projA = window.NexoraProjectsDB.getEmptyProjectTemplate('Проект User A');
        projA.id = 'proj_user_a_123';
        projA.userId = 'user_uuid_aaa';
        await window.NexoraProjectsDB._origSaveProject(projA);

        // Create project for User B
        const projB = window.NexoraProjectsDB.getEmptyProjectTemplate('Проект User B');
        projB.id = 'proj_user_b_456';
        projB.userId = 'user_uuid_bbb';
        await window.NexoraProjectsDB._origSaveProject(projB);

        // As Guest: listProjects should NOT return User A or User B
        const guestList = await window.NexoraProjectsDB.listProjects();
        const guestHasA = guestList.some(p => p.id === 'proj_user_a_123');
        const guestHasB = guestList.some(p => p.id === 'proj_user_b_456');

        // Cleanup
        await window.NexoraProjectsDB._origDeleteProject('proj_user_a_123');
        await window.NexoraProjectsDB._origDeleteProject('proj_user_b_456');

        return {
          guestIsolated: (!guestHasA && !guestHasB),
          guestListCount: guestList.length
        };
      })()
    `);
    console.log('Test 2 - Multi-user Data Isolation:', isolationCheck);
    if (!isolationCheck.guestIsolated) {
      throw new Error('Data isolation failed: guest can see authenticated user projects!');
    }

    // 3. Underlay methods test
    const underlayCheck = await evaluate(`
      (async () => {
        await window.NexoraProjectsDB.saveUnderlay('test_proj_und', { imageUrl: 'data:image/png;base64,123', scale: 1.0 });
        const loaded = await window.NexoraProjectsDB.getUnderlay('test_proj_und');
        await window.NexoraProjectsDB.deleteUnderlay('test_proj_und');
        const afterDelete = await window.NexoraProjectsDB.getUnderlay('test_proj_und');
        return {
          savedOk: !!(loaded && loaded.scale === 1.0),
          deletedOk: afterDelete === null
        };
      })()
    `);
    console.log('Test 3 - Underlays DB Preservation:', underlayCheck);
    if (!underlayCheck.savedOk || !underlayCheck.deletedOk) {
      throw new Error('Underlays DB operations failed');
    }

    const fatalErrors = consoleErrors.filter(e => !e.includes('jsdelivr') && !e.includes('favicon'));
    console.log('Fatal Console Errors:', fatalErrors.length);
    if (fatalErrors.length > 0) throw new Error('Console errors present: ' + fatalErrors.join('; '));

    console.log('================================================================');
    console.log('  ALL V2 SECURITY & ISOLATION CHECKS PASSED (PASS)');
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
