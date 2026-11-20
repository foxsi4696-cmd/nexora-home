const fs = require('fs');
let min = fs.readFileSync('app.min.js', 'utf8');

const target = 'showToast(e?"Тёмная тема интерфейса":"Светлая тема интерфейса")}';
if (min.includes(target)) {
  min = min.replace(target, 'showToast(e?"Тёмная тема интерфейса":"Светлая тема интерфейса");if(typeof scene!=="undefined"&&scene&&typeof THREE!=="undefined"){const bgCol=getCssColor("--col-3d-bg")||(e?"#0F1419":"#F6F8FA");scene.background=new THREE.Color(bgCol);}}');
  fs.writeFileSync('app.min.js', min, 'utf8');
  console.log('app.min.js patched with scene.background update on toggleTheme');
} else {
  console.log('Target not found in app.min.js');
}
