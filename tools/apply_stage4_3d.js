/**
 * Stage 4: 3D Scene background sync with theme tokens and readable dimension badge
 */
const fs = require('fs');

function patchSceneTheme(path) {
  let c = fs.readFileSync(path, 'utf8');
  const before = c;

  // 1. In toggleTheme, update scene.background when theme toggles
  const themeToggleTarget = "showToast(isDark ? 'Тёмная тема интерфейса' : 'Светлая тема интерфейса');";
  const themeToggleReplacement = `showToast(isDark ? 'Тёмная тема интерфейса' : 'Светлая тема интерфейса');
      if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined') {
        const bgCol = getCssColor('--col-3d-bg') || (isDark ? '#0F1419' : '#F6F8FA');
        scene.background = new THREE.Color(bgCol);
      }`;

  if (c.includes(themeToggleTarget) && !c.includes("scene.background = new THREE.Color(bgCol)")) {
    c = c.replace(themeToggleTarget, themeToggleReplacement);
  }

  // 2. Also in theme restore block
  const themeRestoreTarget = "if (label) label.innerText = 'Светлая тема';";
  const themeRestoreReplacement = `if (label) label.innerText = 'Светлая тема';
        if (typeof scene !== 'undefined' && scene && typeof THREE !== 'undefined') {
          const bgCol = getCssColor('--col-3d-bg') || '#0F1419';
          scene.background = new THREE.Color(bgCol);
        }`;

  if (c.includes(themeRestoreTarget) && !c.includes("const bgCol = getCssColor('--col-3d-bg') || '#0F1419'")) {
    c = c.replace(themeRestoreTarget, themeRestoreReplacement);
  }

  if (c === before) {
    console.log(path + ': No changes made (check targets).');
  } else {
    fs.writeFileSync(path, c, 'utf8');
    console.log(path + ': Stage 4 3D scene background theme sync added successfully.');
  }
}

patchSceneTheme('app.js');
patchSceneTheme('app.min.js');
