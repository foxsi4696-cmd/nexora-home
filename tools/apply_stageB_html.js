const fs = require('fs');

let html = fs.readFileSync('index.html', 'utf8');
const target = '<script src="js/camera/sketch_camera.js"></script>';
const addition = '<script src="js/camera/sketch_camera.js"></script>\n  <script src="js/camera/room_focus.js"></script>';

if (!html.includes('js/camera/room_focus.js')) {
  html = html.replace(target, addition);
  fs.writeFileSync('index.html', html, 'utf8');
  console.log('Added room_focus.js script to index.html');
} else {
  console.log('Script already in index.html');
}
