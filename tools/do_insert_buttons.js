const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'index.html');
let html = fs.readFileSync(p, 'utf8');

const tDesktop = 'id="btn-create-column"';
const idxDesktop = html.indexOf(tDesktop);
if (idxDesktop !== -1) {
  const closeBtn = html.indexOf('</button>', idxDesktop);
  if (closeBtn !== -1) {
    const after = closeBtn + '</button>'.length;
    const insert = `
            <button class="create-tool-btn" id="btn-create-rect" onclick="set3DCreateTool('rect')" title="Прямоугольник: два клика или ввод размера с клавиатуры">
              <span>⏹️</span> <span>Прямоугольник</span>
            </button>
            <button class="create-tool-btn" id="btn-create-pushpull" onclick="set3DCreateTool('pushpull')" title="Тяни/толкай: кликните на плоскость и вытяните объём">
              <span>⬆️</span> <span>Тяни/толкай</span>
            </button>`;
    html = html.substring(0, after) + insert + html.substring(after);
    console.log('Added desktop buttons');
  }
}

const tMob = 'id="btn-mob-create-furniture"';
const idxMob = html.indexOf(tMob);
if (idxMob !== -1) {
  const closeMob = html.indexOf('</button>', idxMob);
  if (closeMob !== -1) {
    const afterMob = closeMob + '</button>'.length;
    const insertMob = `
            <button class="mobile-create-item" id="btn-mob-create-rect" onclick="handleMobileCreateItem('rect');">
              <span class="create-item-icon">⏹️</span>
              <span class="create-item-title">Прямоугольник</span>
            </button>
            <button class="mobile-create-item" id="btn-mob-create-pushpull" onclick="handleMobileCreateItem('pushpull');">
              <span class="create-item-icon">⬆️</span>
              <span class="create-item-title">Тяни/толкай</span>
            </button>`;
    html = html.substring(0, afterMob) + insertMob + html.substring(afterMob);
    console.log('Added mobile buttons');
  }
}

fs.writeFileSync(p, html, 'utf8');
console.log('Done inserting buttons.');
