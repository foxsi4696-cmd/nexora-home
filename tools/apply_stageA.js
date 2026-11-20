const fs = require('fs');

let html = fs.readFileSync('index.html', 'utf8');
const target = '<div class="viewport-floor-bar" id="viewport-floor-bar">';
const replacement = '<div class="viewport-floor-bar" id="viewport-floor-bar" style="display:none !important;">';
if (html.includes(target)) {
  html = html.replace(target, replacement);
  fs.writeFileSync('index.html', html, 'utf8');
  console.log('Successfully hid viewport-floor-bar');
} else {
  console.log('Target already replaced or not found');
}
