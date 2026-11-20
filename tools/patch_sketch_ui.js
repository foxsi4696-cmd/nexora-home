const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'index.html');
let html = fs.readFileSync(p, 'utf8');

// 1. Desktop creation toolbar
if (!html.includes('btn-create-rect')) {
  const target = `<button class="create-tool-btn" id="btn-create-column" onclick="set3DCreateTool('column')" title="Колонна: кликните по сетке 50 мм для установки колонны">
              <span>🏛️</span> <span>Колонна</span>
            </button>`;
  const addition = target + `
            <button class="create-tool-btn" id="btn-create-rect" onclick="set3DCreateTool('rect')" title="Прямоугольник: два клика или ввод размера с клавиатуры">
              <span>⏹️</span> <span>Прямоугольник</span>
            </button>
            <button class="create-tool-btn" id="btn-create-pushpull" onclick="set3DCreateTool('pushpull')" title="Тяни/толкай: кликните на плоскость и вытяните объём">
              <span>⬆️</span> <span>Тяни/толкай</span>
            </button>`;
  html = html.replace(target, addition);
}

// 2. Mobile sheet items
if (!html.includes('btn-mob-create-rect')) {
  const mobTarget = `<button class="mobile-create-item" id="btn-mob-create-furniture" onclick="handleMobileCreateItem('furniture');">
              <span class="create-item-icon">🛋️</span>
              <span class="create-item-title">Мебель</span>
            </button>`;
  const mobAddition = mobTarget + `
            <button class="mobile-create-item" id="btn-mob-create-rect" onclick="handleMobileCreateItem('rect');">
              <span class="create-item-icon">⏹️</span>
              <span class="create-item-title">Прямоугольник</span>
            </button>
            <button class="mobile-create-item" id="btn-mob-create-pushpull" onclick="handleMobileCreateItem('pushpull');">
              <span class="create-item-icon">⬆️</span>
              <span class="create-item-title">Тяни/толкай</span>
            </button>`;
  html = html.replace(mobTarget, mobAddition);
}

// 3. Scripts
if (!html.includes('js/tools/draw.js')) {
  const scriptTarget = `<script src="js/blueprint/blueprint_generator.js"></script>`;
  const scriptAddition = scriptTarget + `
  <script src="js/tools/snap.js"></script>
  <script src="js/tools/input.js"></script>
  <script src="js/tools/draw.js"></script>
  <script src="js/tools/pushpull.js"></script>`;
  html = html.replace(scriptTarget, scriptAddition);
}

fs.writeFileSync(p, html, 'utf8');
console.log('index.html updated successfully with SketchUp tools!');
