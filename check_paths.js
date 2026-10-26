const fs = require('fs');
const content = fs.readFileSync('nexora-data.js', 'utf8');
const lines = content.split('\n');
lines.forEach((l, i) => {
  if (l.includes('thumbs') || l.includes('.svg')) {
    console.log(i + 1, l.trim());
  }
});
