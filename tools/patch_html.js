const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

const target1 = '<link rel="stylesheet" href="tokens.css">';
const replacement1 = '<link rel="stylesheet" href="css/tokens.css">\n  <link rel="stylesheet" href="tokens.css">';

const target2 = '>48 500 000 ₸<';
const replacement2 = '>66 120 000 ₸<';

if (html.includes(target1)) {
  html = html.replace(target1, replacement1);
  console.log('Replaced tokens link');
}

if (html.includes(target2)) {
  html = html.replace(target2, replacement2);
  console.log('Replaced estimate in header');
}

fs.writeFileSync('index.html', html, 'utf8');
console.log('Done patching index.html');
