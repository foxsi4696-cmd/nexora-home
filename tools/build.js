/**
 * tools/build.js
 * Скрипт сборки NEXORA HOME:
 * 1. Минифицирует app.js -> app.min.js через terser
 * 2. Минифицирует app.css -> app.min.css
 * 3. Получает текущий git commit hash
 * 4. Обновляет кэш-бастинг (?v=<hash>) в index.html
 * 5. Обновляет версию Service Worker nexora-shell-v10 в sw.js
 * 6. Обновляет номер сборки в блоке «Ещё» в index.html
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('=== СБОРКА ПРОЕКТА NEXORA HOME ===');

const rootDir = path.resolve(__dirname, '..');

// 1. Git short hash
let commitHash = 'prod';
try {
  commitHash = execSync('git rev-parse --short HEAD', { cwd: rootDir, encoding: 'utf8' }).trim();
} catch (e) {
  commitHash = 'v' + Date.now().toString(36);
}
console.log(`Текущий коммит: ${commitHash}`);

// 2. Минификация app.js -> app.min.js
console.log('Минификация app.js...');
try {
  execSync('npx terser app.js -c -m -o app.min.js', { cwd: rootDir, stdio: 'inherit' });
  const statJs = fs.statSync(path.join(rootDir, 'app.min.js'));
  console.log(`app.min.js собран успешно (${(statJs.size / 1024).toFixed(1)} КБ)`);
} catch (e) {
  console.error('Ошибка сборки app.min.js:', e.message);
  process.exit(1);
}

// 3. Минификация app.css -> app.min.css
console.log('Минификация app.css...');
try {
  const cssRaw = fs.readFileSync(path.join(rootDir, 'app.css'), 'utf8');
  // Чистая минификация CSS
  const cssMin = cssRaw
    .replace(/\/\*[\s\S]*?\*\//g, '')       // Удаление комментариев
    .replace(/\s+/g, ' ')                  // Сжатие пробелов
    .replace(/\s*([\{\}\:\;\,])\s*/g, '$1') // Удаление пробелов вокруг спецсимволов
    .replace(/\;(?=\})/g, '')              // Удаление лишних точек с запятой перед }
    .trim();
  fs.writeFileSync(path.join(rootDir, 'app.min.css'), cssMin, 'utf8');
  const statCss = fs.statSync(path.join(rootDir, 'app.min.css'));
  console.log(`app.min.css собран успешно (${(statCss.size / 1024).toFixed(1)} КБ)`);
} catch (e) {
  console.error('Ошибка сборки app.min.css:', e.message);
  process.exit(1);
}

// 4. Обновление sw.js (nexora-shell-v10)
console.log('Обновление sw.js...');
const swPath = path.join(rootDir, 'sw.js');
let swContent = fs.readFileSync(swPath, 'utf8');
swContent = swContent.replace(/const CACHE_NAME = 'nexora-shell-v\d+';/, "const CACHE_NAME = 'nexora-shell-v10';");
fs.writeFileSync(swPath, swContent, 'utf8');
console.log('sw.js обновлён на nexora-shell-v10');

// 5. Обновление index.html (?v= и номер сборки в «Ещё»)
console.log('Обновление index.html...');
const indexPath = path.join(rootDir, 'index.html');
let indexHtml = fs.readFileSync(indexPath, 'utf8');

// Обновление ?v= версионирования
indexHtml = indexHtml.replace(/\?v=[a-zA-Z0-9_\-]+/g, `?v=${commitHash}`);

// Обновление номера сборки в заголовке кнопки Сохранить
indexHtml = indexHtml.replace(/title="Сохранить проект · feature\/redesign · [^"]+"/, `title="Сохранить проект · feature/redesign · ${commitHash}"`);

// Обновление номера сборки в блоке «Ещё»
indexHtml = indexHtml.replace(/Nexora Home v1\.1\.0 · сборка [a-zA-Z0-9_\-]+/, `Nexora Home v1.1.0 · сборка ${commitHash}`);

fs.writeFileSync(indexPath, indexHtml, 'utf8');
console.log(`index.html обновлён (?v=${commitHash}, сборка ${commitHash})`);

console.log('=== СБОРКА УСПЕШНО ЗАВЕРШЕНА ===');
