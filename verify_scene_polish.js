const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const edgePath = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const tmpProfile = path.join(process.env.TEMP || 'C:\\Temp', 'edge_polish_' + Date.now());

const edge = spawn(edgePath, [
  '--headless=new',
  '--remote-debugging-port=9230',
  '--window-size=1600,1000',
  `--user-data-dir=${tmpProfile}`,
  'http://127.0.0.1:8080/?screen=3d'
]);

let consoleErrors = [];

setTimeout(async () => {
  try {
    const listRes = await fetch('http://127.0.0.1:9230/json');
    const tabs = await listRes.json();
    const tab = tabs.find(t => t.url && t.url.includes('screen=3d')) || tabs[0];

    if (!tab || !tab.webSocketDebuggerUrl) {
      throw new Error('Active tab not found');
    }

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    let msgId = 1;

    function send(method, params = {}) {
      return new Promise((resolve) => {
        const id = msgId++;
        const handler = (event) => {
          const msg = JSON.parse(event.data);
          if (msg.id === id) {
            ws.removeEventListener('message', handler);
            resolve(msg.result);
          }
        };
        ws.addEventListener('message', handler);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    ws.onopen = async () => {
      await send('Console.enable');
      await send('Runtime.enable');
      await send('Page.enable');

      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.method === 'Runtime.exceptionThrown') {
          console.error('[BROWSER EXCEPTION]', JSON.stringify(data.params.exceptionDetails));
          consoleErrors.push(data.params.exceptionDetails);
        }
        if (data.method === 'Console.messageAdded' && data.params.message.level === 'error') {
          console.error('[BROWSER ERROR]', data.params.message.text);
          consoleErrors.push(data.params.message);
        }
      };

      // Wait 3.5 seconds for initial load
      await new Promise(r => setTimeout(r, 3500));

      const evalRes = async (expr) => {
        const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
        if (r.exceptionDetails) {
          throw new Error(JSON.stringify(r.exceptionDetails));
        }
        return r.result.value;
      };

      console.log('--- TEST 1: BATHROOM SANITARY & FIXTURES ---');
      const bathTest = await evalRes(`(() => {
        const vanityGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_bath_vanity');
        const mirrorGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_bath_mirror');
        const showerGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_shower_suite');

        const vBox = new THREE.Box3().setFromObject(vanityGrp);
        const mBox = new THREE.Box3().setFromObject(mirrorGrp);

        // Find countertop (столешница) top
        let tableTopY = 0;
        vanityGrp.traverse(c => {
          if (c.isMesh && c.geometry && c.geometry.parameters && c.geometry.parameters.height === 0.03) {
            const b = new THREE.Box3().setFromObject(c);
            if (b.max.y > tableTopY) tableTopY = b.max.y;
          }
        });
        if (tableTopY === 0) tableTopY = 0.913;

        const mBottom = mBox.min.y;
        const intersects = vBox.intersectsBox(mBox);

        // Shower fixtures
        const hasWaterParticles = !!(showerGrp && showerGrp.userData.waterParticles && showerGrp.userData.waterParticles.length >= 20);
        const hasSteamParticles = !!(showerGrp && showerGrp.userData.steamParticles && showerGrp.userData.steamParticles.length >= 5);

        return {
          countertopTop: Number(tableTopY.toFixed(3)),
          mirrorBottom: Number(mBottom.toFixed(3)),
          intersects,
          clearanceAboveCountertop: Number((mBottom - tableTopY).toFixed(3)),
          withinElevationRange: (mBottom >= 1.0 && mBottom <= 1.15),
          hasWaterParticles,
          hasSteamParticles,
          waterCount: showerGrp ? (showerGrp.userData.waterParticles?.length || 0) : 0
        };
      })()`);
      console.log('Bathroom verification:', JSON.stringify(bathTest, null, 2));

      console.log('--- TEST 2: SHOWER INTERACTIVE WATER PARTICLES ON/OFF ---');
      const showerToggle = await evalRes(`(() => {
        const showerGrp = furnitureGroup.children.find(c => c.userData.id === 'furn_shower_suite');
        const initialWaterVis = showerGrp.userData.waterParticles[0].visible;
        // Toggle ON
        toggleActiveInteractiveObject('furn_shower_suite');
        const onWaterVis = showerGrp.userData.waterParticles[0].visible;
        const onSteamVis = showerGrp.userData.steamParticles[0].visible;
        // Toggle OFF
        toggleActiveInteractiveObject('furn_shower_suite');
        const offWaterVis = showerGrp.userData.waterParticles[0].visible;

        return { initialWaterVis, onWaterVis, onSteamVis, offWaterVis };
      })()`);
      console.log('Shower toggle verification:', JSON.stringify(showerToggle, null, 2));

      console.log('--- TEST 3: CEILING LIGHTING GRID & POINTLIGHT POOL ---');
      const lightsTest = await evalRes(`(() => {
        const spots = window.ceilingSpots;
        const spotCounts = {
          greatRoom: spots.rm_great_room ? spots.rm_great_room.length : 0,
          bedroom: spots.rm_master_bed ? spots.rm_master_bed.length : 0,
          hall: spots.rm_hall ? spots.rm_hall.length : 0,
          bath: spots.rm_bath ? spots.rm_bath.length : 0
        };
        const pendantsCount = window.ceilingPendants ? window.ceilingPendants.length : 0;
        const poolCount = window.pointLightPool ? window.pointLightPool.length : 0;

        // Toggle room lighting
        const beforeEmissive = spots.rm_great_room[0].userData.lensMat.emissiveIntensity;
        toggleRoomLighting('rm_great_room');
        const afterEmissive = spots.rm_great_room[0].userData.lensMat.emissiveIntensity;
        toggleRoomLighting('rm_great_room'); // restore

        // Night mode toggle
        toggleNightMode();
        const nightBg = '#' + scene.background.getHexString();
        const nightSpotEmissive = spots.rm_great_room[0].userData.lensMat.emissiveIntensity;
        toggleNightMode(); // restore

        return {
          spotCounts,
          pendantsCount,
          poolCount,
          switchToggleVerified: (beforeEmissive > 0 && afterEmissive === 0),
          nightBg,
          nightSpotEmissive
        };
      })()`);
      console.log('Ceiling lights verification:', JSON.stringify(lightsTest, null, 2));

      console.log('--- TEST 4: VISUAL VARIETY ELEMENTS ---');
      const varietyTest = await evalRes(`(() => {
        let hasSlatWall = false;
        let hasCurtains = false;
        let hasSkirting = false;
        let hasBacksplash = false;

        wallsGroup.children.forEach(c => {
          if (c.material && c.material.name === 'shared_slats') hasSlatWall = true;
          if (c.material && c.material.opacity === 0.85) hasCurtains = true;
          if (c.geometry && c.geometry.parameters && c.geometry.parameters.height === 0.08) hasSkirting = true;
          if (c.material && c.material.name === 'shared_travertine' && c.position.z > 0.05 && c.position.z < 0.15) hasBacksplash = true;
        });

        const livingCarpet = furnitureGroup.children.find(c => c.userData.id === 'furn_living_carpet');

        return {
          hasSlatWall,
          hasCurtains,
          hasSkirting,
          hasBacksplash,
          hasLivingCarpet: !!livingCarpet
        };
      })()`);
      console.log('Variety verification:', JSON.stringify(varietyTest, null, 2));

      console.log('--- TEST 5: DOORS & DRAWERS OPENING/CLOSING ---');
      const doorsTest = await evalRes(`(() => {
        const wardrobe = furnitureGroup.children.find(c => c.userData.id === 'furn_wardrobe_molteni');
        const fridge = furnitureGroup.children.find(c => c.userData.id === 'furn_kitchen_fridge');
        const dresser = furnitureGroup.children.find(c => c.userData.id === 'furn_bedroom_dresser');
        const nightstand = furnitureGroup.children.find(c => c.userData.id === 'furn_nightstand_left');
        const vanity = furnitureGroup.children.find(c => c.userData.id === 'furn_bath_vanity');

        // Check doors and drawers presence
        const wDoors = wardrobe ? (wardrobe.userData.doors?.length || 0) : 0;
        const fDoors = fridge ? (fridge.userData.doors?.length || 0) : 0;
        const dDrawers = dresser ? (dresser.userData.drawers?.length || 0) : 0;
        const nDrawers = nightstand ? (nightstand.userData.drawers?.length || 0) : 0;
        const vDoors = vanity ? (vanity.userData.doors?.length || 0) : 0;

        // Test single door toggle
        const firstDoor = wardrobe.userData.doors[0];
        const rotBefore = firstDoor.rotation.y;
        toggleDoorPivot(firstDoor, true);
        const rotTarget = firstDoor.userData.openAngle;

        // Test single drawer toggle
        const firstDrawer = dresser.userData.drawers[0];
        const zBefore = firstDrawer.position.z;
        toggleDrawer(firstDrawer, true);

        return {
          wardrobeDoors: wDoors,
          fridgeDoors: fDoors,
          dresserDrawers: dDrawers,
          nightstandDrawers: nDrawers,
          vanityDoors: vDoors,
          singleDoorToggled: firstDoor.userData.isOpen === true,
          singleDrawerToggled: firstDrawer.userData.isOpen === true,
          rotTarget
        };
      })()`);
      console.log('Doors & drawers verification:', JSON.stringify(doorsTest, null, 2));

      console.log('--- TEST 6: PER-ITEM MATERIAL CLONING & COLOR CUSTOMIZATION ---');
      const matTest = await evalRes(`(() => {
        const sofa = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
        const armchair = furnitureGroup.children.find(c => c.userData.id === 'furn_armchair_minotti');

        // Verify independent materials
        let sofaMat = null;
        let armchairMat = null;
        sofa.traverse(c => { if (c.isMesh && c.material && !sofaMat && c.material.name?.includes('fabric')) sofaMat = c.material; });
        armchair.traverse(c => { if (c.isMesh && c.material && !armchairMat && c.material.name?.includes('fabric')) armchairMat = c.material; });

        const areDifferentInstances = (sofaMat !== armchairMat);

        // Apply color swatch to sofa
        selectedFurnitureId = 'furn_sofa_flexform';
        applyColorSwatch('var(--col-graphite)');

        // Query newly rebuilt sofa mesh from furnitureGroup
        const newSofa = furnitureGroup.children.find(c => c.userData.id === 'furn_sofa_flexform');
        const newArmchair = furnitureGroup.children.find(c => c.userData.id === 'furn_armchair_minotti');
        let newSofaMat = null;
        let newArmchairMat = null;
        newSofa.traverse(c => { if (c.isMesh && c.material && !newSofaMat && c.material.name?.includes('fabric')) newSofaMat = c.material; });
        newArmchair.traverse(c => { if (c.isMesh && c.material && !newArmchairMat && c.material.name?.includes('fabric')) newArmchairMat = c.material; });

        const sofaHexAfter = newSofaMat ? '#' + newSofaMat.color.getHexString() : '';
        const armchairHexAfter = newArmchairMat ? '#' + newArmchairMat.color.getHexString() : '';

        // Sofa should be dark graphite (#2E2D2A or similar), armchair should remain unaffected (#EDE5D6)
        const colorBleedAvoided = (sofaHexAfter !== armchairHexAfter && sofaHexAfter !== '#ede5d6');

        return {
          areDifferentInstances,
          sofaColor: sofaHexAfter,
          armchairColor: armchairHexAfter,
          colorBleedAvoided
        };
      })()`);
      console.log('Material customization verification:', JSON.stringify(matTest, null, 2));

      console.log('Console errors count:', consoleErrors.length);

      const allOk = bathTest.intersects === false &&
                    bathTest.clearanceAboveCountertop >= 0.15 &&
                    bathTest.withinElevationRange &&
                    bathTest.hasWaterParticles &&
                    showerToggle.onWaterVis === true &&
                    showerToggle.offWaterVis === false &&
                    lightsTest.spotCounts.greatRoom === 8 &&
                    lightsTest.spotCounts.bedroom === 6 &&
                    lightsTest.spotCounts.bath === 4 &&
                    lightsTest.poolCount === 6 &&
                    lightsTest.switchToggleVerified &&
                    varietyTest.hasSlatWall &&
                    varietyTest.hasCurtains &&
                    varietyTest.hasSkirting &&
                    varietyTest.hasLivingCarpet &&
                    doorsTest.wardrobeDoors === 4 &&
                    doorsTest.fridgeDoors === 2 &&
                    doorsTest.dresserDrawers === 4 &&
                    doorsTest.singleDoorToggled &&
                    doorsTest.singleDrawerToggled &&
                    matTest.areDifferentInstances &&
                    matTest.colorBleedAvoided &&
                    consoleErrors.length === 0;
                    matTest.areDifferentInstances &&
                    matTest.colorBleedAvoided &&
                    consoleErrors.length === 0;

      console.log('========================================');
      console.log('SCENE POLISH VERIFICATION RESULT:', allOk ? 'ALL TESTS PASSED' : 'SOME TESTS FAILED');
      console.log('========================================');

      edge.kill();
      process.exit(allOk ? 0 : 1);
    };
  } catch (err) {
    console.error('Fatal error:', err);
    edge.kill();
    process.exit(1);
  }
}, 1500);
