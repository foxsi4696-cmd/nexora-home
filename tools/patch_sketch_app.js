const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'app.js');
let app = fs.readFileSync(p, 'utf8');

// Check if already patched
if (!app.includes('sketchRectTool')) {
  const target = `function set3DCreateTool(toolType) {
      currentCreateTool3D = (currentCreateTool3D === toolType) ? null : toolType;
      window.currentCreateTool3D = currentCreateTool3D;
      document.querySelectorAll('.create-tool-btn').forEach(btn => btn.classList.remove('active'));
      if (currentCreateTool3D) {
        const btn = document.getElementById(\`btn-create-\${currentCreateTool3D}\`);
        if (btn) btn.classList.add('active');
        const names = { wall: 'Стена', floor: 'Пол', ceiling: 'Перекрытие', cube: 'Куб', column: 'Колонна' };
        showToast(\`Инструмент: \${names[currentCreateTool3D] || currentCreateTool3D}. Кликните на сетку в 3D.\`);
      }
    }`;

  const replacement = `let sketchRectTool = null;
    let sketchPushPullTool = null;
    window.sketchActiveState = null;

    function initSketchCoreTools() {
      if (window.NexoraRectangleTool && !sketchRectTool) {
        sketchRectTool = new window.NexoraRectangleTool();
      }
      if (window.NexoraPushPullTool && !sketchPushPullTool) {
        sketchPushPullTool = new window.NexoraPushPullTool();
      }
    }

    function set3DCreateTool(toolType) {
      initSketchCoreTools();
      currentCreateTool3D = (currentCreateTool3D === toolType) ? null : toolType;
      window.currentCreateTool3D = currentCreateTool3D;
      document.querySelectorAll('.create-tool-btn').forEach(btn => btn.classList.remove('active'));
      if (currentCreateTool3D) {
        const btn = document.getElementById(\`btn-create-\${currentCreateTool3D}\`);
        if (btn) btn.classList.add('active');
        const names = {
          wall: 'Стена',
          floor: 'Пол',
          ceiling: 'Перекрытие',
          cube: 'Куб',
          column: 'Колонна',
          rect: 'Прямоугольник (два клика или ввод размера)',
          pushpull: 'Тяни/толкай (клик на плоскость для вытягивания)'
        };
        showToast(\`Инструмент: \${names[currentCreateTool3D] || currentCreateTool3D}. Кликните на сцену.\`);
      }
    }`;

  app = app.replace(target, replacement);

  // Hook into onSingleClickCanvas for rect & pushpull tools
  const clickTarget = `if (currentCreateTool3D) {
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const targetPoint = new THREE.Vector3();
        raycaster.ray.intersectPlane(groundPlane, targetPoint);
        if (targetPoint) {
          const sx = Math.round(targetPoint.x / 0.05) * 0.05;
          const sz = Math.round(targetPoint.z / 0.05) * 0.05;
          place3DObject(currentCreateTool3D, sx, sz);
        }
        return;
      }`;

  const clickReplacement = `if (currentCreateTool3D) {
        initSketchCoreTools();
        const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        const targetPoint = new THREE.Vector3();
        raycaster.ray.intersectPlane(groundPlane, targetPoint);

        if (currentCreateTool3D === 'rect') {
          if (targetPoint && sketchRectTool) {
            const sx = Math.round(targetPoint.x / 0.05) * 0.05;
            const sz = Math.round(targetPoint.z / 0.05) * 0.05;
            if (!sketchRectTool.active) {
              sketchRectTool.start({ x: sx, z: sz });
              showToast('Первый угол задан. Кликните второй угол или введите размер (напр. 3500; 4000)');
            } else {
              sketchRectTool.onMouseMove({ x: sx, z: sz });
              const created = sketchRectTool.commit();
              if (created) {
                place3DObject('floor', created.position.x, created.position.z);
                showToast(\`Прямоугольник создан: \${created.length.toFixed(2)}×\${created.width.toFixed(2)} м\`);
              }
            }
          }
          return;
        }

        if (currentCreateTool3D === 'pushpull') {
          if (sketchPushPullTool) {
            const hits = raycaster.intersectObjects(furnitureGroup.children.concat(wallsGroup.children), true);
            if (hits.length > 0) {
              const root = hits[0].object;
              sketchPushPullTool.start(root.userData, hits[0].point.y);
              // Extrude up by default standard wall height 2.8m
              const res = sketchPushPullTool.applyInput('2800');
              if (res) {
                root.scale.y = (root.userData.height || 2.8) / (root.geometry && root.geometry.parameters ? (root.geometry.parameters.height || 1) : 1);
                showToast('Объём вытянут на 2.80 м (стены/этаж)');
              }
            } else {
              showToast('Кликните на горизонтальную плоскость объекта для вытягивания');
            }
          }
          return;
        }

        if (targetPoint) {
          const sx = Math.round(targetPoint.x / 0.05) * 0.05;
          const sz = Math.round(targetPoint.z / 0.05) * 0.05;
          place3DObject(currentCreateTool3D, sx, sz);
        }
        return;
      }`;

  app = app.replace(clickTarget, clickReplacement);

  // Hook mobile create handler for rect & pushpull
  const mobTarget = `function handleMobileCreateItem(type) {
      if (type === 'furniture') {
        switchNavScreen('catalog');
        toggleMobileCreateSheet(false);
        return;
      }
      if (typeof place3DObject === 'function') {
        place3DObject(type, 0, 0);
      }
      toggleMobileCreateSheet(false);
    }`;

  const mobReplacement = `function handleMobileCreateItem(type) {
      if (type === 'furniture') {
        switchNavScreen('catalog');
        toggleMobileCreateSheet(false);
        return;
      }
      if (type === 'rect' || type === 'pushpull') {
        set3DCreateTool(type);
        toggleMobileCreateSheet(false);
        return;
      }
      if (typeof place3DObject === 'function') {
        place3DObject(type, 0, 0);
      }
      toggleMobileCreateSheet(false);
    }`;

  app = app.replace(mobTarget, mobReplacement);

  // Keyboard shortcut listener for numeric input when rectangle or pushpull active
  const keyTarget = `window.addEventListener('keydown', (e) => {`;
  if (app.includes(keyTarget)) {
    const keyAddition = keyTarget + `
      if (window.currentCreateTool3D === 'rect' || window.currentCreateTool3D === 'pushpull') {
        if (e.key === 'Enter') {
          const inputVal = window.prompt('Введите размеры (напр. 3500; 4000 или 2800):');
          if (inputVal) {
            if (window.currentCreateTool3D === 'rect' && sketchRectTool) {
              const created = sketchRectTool.applyInput(inputVal);
              if (created) {
                place3DObject('floor', created.position.x, created.position.z);
                showToast(\`Прямоугольник создан: \${created.length.toFixed(2)}×\${created.width.toFixed(2)} м\`);
              }
            } else if (window.currentCreateTool3D === 'pushpull' && sketchPushPullTool) {
              sketchPushPullTool.applyInput(inputVal);
              showToast(\`Вытянуто на \${inputVal} мм\`);
            }
          }
        }
      }`;
    app = app.replace(keyTarget, keyAddition);
  }

  fs.writeFileSync(p, app, 'utf8');
  console.log('app.js updated successfully with SketchUp tools handlers!');
} else {
  console.log('app.js already contains SketchUp tools handlers.');
}
