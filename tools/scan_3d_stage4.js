const fs = require('fs');
const appJs = fs.readFileSync('app.js', 'utf8');

const checks = [
  'scene.background',
  'gridHelper',
  'selectionHelper',
  'outlineColor',
  'dimsHtml',
  'showWallDimBadge',
  'getCssColor'
];

checks.forEach(c => {
  const matches = [];
  const lines = appJs.split('\n');
  lines.forEach((l, i) => {
    if (l.includes(c)) {
      matches.push(`${i+1}: ${l.trim().substring(0, 100)}`);
    }
  });
  console.log(`=== ${c} (${matches.length}) ===`);
  matches.slice(0, 5).forEach(m => console.log('  ' + m));
});
