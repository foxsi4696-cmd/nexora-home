const fs = require('fs');

function search(file, query) {
  if (!fs.existsSync(file)) return;
  const content = fs.readFileSync(file, 'utf8');
  const lines = content.split('\n');
  lines.forEach((l, i) => {
    if (l.toLowerCase().includes(query.toLowerCase())) {
      console.log(`${file}:${i+1}: ${l.trim().substring(0, 120)}`);
    }
  });
}

console.log('--- Search Cloud buttons in index.html ---');
search('index.html', 'cloud');
search('index.html', 'облак');

console.log('--- Search Price in index.html ---');
search('index.html', 'rail-btn-prices');
search('index.html', 'screen-view-prices');

console.log('--- Search Room area calculation in app.js ---');
search('app.js', 'renderroom');
search('app.js', 'area');
