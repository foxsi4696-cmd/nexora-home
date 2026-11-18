const fs = require('fs');
const css = fs.readFileSync('app.css', 'utf8');
const lines = css.split('\n');

const keywords = ['screen-panel', 'project-card', 'catalog-card', 'material-card', 'sample-card', 'estimate-table', 'price-table', 'subtab-btn'];

lines.forEach((l, idx) => {
  for (const k of keywords) {
    if (l.includes(k)) {
      console.log(`${idx + 1}: ${l.trim().substring(0, 100)}`);
      break;
    }
  }
});
