const fs = require('fs');

function searchCode(pattern) {
  ['app.js', 'nexora-data.js', 'nexora-projects.js', 'nexora-builder.js'].forEach(file => {
    if (!fs.existsSync(file)) return;
    const content = fs.readFileSync(file, 'utf8');
    const lines = content.split('\n');
    lines.forEach((l, i) => {
      if (l.includes(pattern)) {
        console.log(`${file}:${i+1}: ${l.trim().substring(0, 120)}`);
      }
    });
  });
}

console.log('--- Searching proj_villa_108 ---');
searchCode('proj_villa_108');
console.log('--- Searching 61690000 or 6169 or 2018 or 1900 ---');
searchCode('6169');
searchCode('2018');
searchCode('11000000');
searchCode('5000000');
