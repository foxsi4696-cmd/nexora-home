const fs = require('fs');
const path = require('path');

const p = path.join(__dirname, '..', 'samples', 'index.json');
const idx = JSON.parse(fs.readFileSync(p, 'utf8'));
idx.forEach(s => {
  if (s.id !== 'cottage_150') {
    s.hidden = true;
  } else {
    s.hidden = false;
  }
});
fs.writeFileSync(p, JSON.stringify(idx, null, 2), 'utf8');
console.log('Done: samples/index.json updated. Only cottage_150 is visible.');
