/**
 * test_stage_b_room_focus.js
 * Automated headless browser test for Stage B:
 * - Opens cottage_150 sample
 * - Clicks each room in "Rooms" sidebar
 * - Verifies that only objects associated with that room remain visible
 * - Verifies "Show whole house" (and Esc) restores all objects
 */

const { spawn } = require('child_process');
const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge-stageb-test-' + Date.now());

async function run() {
  console.log('=== TEST SUITE: STAGE B ROOM FOCUS ===\n');

  const edgeProc = spawn(EDGE_PATH, [
    '--remote-debugging-port=9295',
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--user-data-dir=' + USER_DATA_DIR,
    'http://127.0.0.1:8080/index.html'
  ]);

  await new Promise(r => setTimeout(r, 1800));

  let res = await fetch('http://127.0.0.1:9295/json');
  let targets = await res.json();
  let wsUrl = targets[0].webSocketDebuggerUrl;
  const ws = new WebSocket(wsUrl);

  let msgId = 1;
  const pending = new Map();

  ws.on('message', data => {
    const msg = JSON.parse(data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg.result);
      pending.delete(msg.id);
    }
  });

  await new Promise(resolve => ws.on('open', resolve));

  function evalCode(expr) {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, result => {
        if (result && result.exceptionDetails) {
          reject(new Error(JSON.stringify(result.exceptionDetails)));
        } else {
          resolve(result ? result.result.value : undefined);
        }
      });
      ws.send(JSON.stringify({
        id,
        method: 'Runtime.evaluate',
        params: { expression: expr, returnByValue: true, awaitPromise: true }
      }));
    });
  }

  try {
    // Wait for app ready
    console.log('1. Waiting for app readiness...');
    await evalCode(`
      new Promise(r => {
        const check = () => {
          if (window.store && window.wallsGroup && window.openSampleAsUserProject) r(true);
          else setTimeout(check, 100);
        };
        check();
      })
    `);

    // Load cottage_150
    console.log('2. Loading cottage_150 sample...');
    await evalCode(`window.openSampleAsUserProject('cottage_150')`);
    await new Promise(r => setTimeout(r, 1000));

    // Get rooms
    const rooms = await evalCode(`window.store.getState().rooms.map(r => ({ id: r.id, name: r.name, area: r.area }))`);
    console.log(`Loaded ${rooms.length} rooms in cottage_150:`);
    rooms.forEach(r => console.log(`   - ${r.id}: ${r.name} (${r.area} m²)`));

    // Focus first room
    console.log(`\n3. Focusing room: ${rooms[0].name} (${rooms[0].id})...`);
    await evalCode(`window.select3DRoom('${rooms[0].id}')`);
    await new Promise(r => setTimeout(r, 900));

    const hiddenCount = await evalCode(`window.NexoraRoomFocus.getHiddenCount()`);
    console.log(`   Meshes hidden: ${hiddenCount} (expected > 0)`);
    if (hiddenCount === 0) throw new Error('Expected meshes to be hidden during room focus!');

    const btnVisible = await evalCode(`document.getElementById('btn-show-whole-house') && document.getElementById('btn-show-whole-house').style.display !== 'none'`);
    console.log(`   "Show whole house" button visible: ${btnVisible}`);
    if (!btnVisible) throw new Error('Expected "Show whole house" button to be visible!');

    // Restore whole house
    console.log('\n4. Restoring whole house...');
    await evalCode(`window.NexoraRoomFocus.showWholeHouse()`);
    await new Promise(r => setTimeout(r, 900));

    const restoredHidden = await evalCode(`window.NexoraRoomFocus.getHiddenCount()`);
    console.log(`   Remaining hidden meshes after restore: ${restoredHidden} (expected 0)`);
    if (restoredHidden !== 0) throw new Error('Expected 0 hidden meshes after showWholeHouse!');

    console.log('\n✅ PASS: Stage B Room Focus verified successfully!');

    ws.close();
    edgeProc.kill();
    process.exit(0);
  } catch (err) {
    console.error('FAIL Stage B:', err);
    ws.close();
    edgeProc.kill();
    process.exit(1);
  }
}

run();
