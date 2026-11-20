const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

if (!html.includes('js/camera/sketch_camera.js')) {
  html = html.replace('<script src="app.js"></script>', '<script src="js/camera/sketch_camera.js"></script>\r\n  <script src="app.js"></script>');
  fs.writeFileSync('index.html', html, 'utf8');
  console.log('Added sketch_camera.js to index.html');
} else {
  console.log('sketch_camera.js already in index.html');
}
