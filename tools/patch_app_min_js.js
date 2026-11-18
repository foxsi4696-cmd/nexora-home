const fs = require('fs');
let code = fs.readFileSync('app.min.js', 'utf8');
const sunSvg = "'<svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"5\"/><line x1=\"12\" y1=\"1\" x2=\"12\" y2=\"3\"/><line x1=\"12\" y1=\"21\" x2=\"12\" y2=\"23\"/><line x1=\"4.22\" y1=\"4.22\" x2=\"5.64\" y2=\"5.64\"/><line x1=\"18.36\" y1=\"18.36\" x2=\"19.78\" y2=\"19.78\"/><line x1=\"1\" y1=\"12\" x2=\"3\" y2=\"12\"/><line x1=\"21\" y1=\"12\" x2=\"23\" y2=\"12\"/><line x1=\"4.22\" y1=\"19.78\" x2=\"5.64\" y2=\"18.36\"/><line x1=\"18.36\" y1=\"5.64\" x2=\"19.78\" y2=\"4.22\"/></svg>'";
const moonSvg = "'<svg width=\"13\" height=\"13\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z\"/></svg>'";

if (code.includes('icon.innerText=isDark?"☀️":"🌙"')) {
  code = code.replace('icon.innerText=isDark?"☀️":"🌙"', 'icon.innerHTML=isDark?' + sunSvg + ':' + moonSvg);
  console.log('Replaced toggleTheme in app.min.js');
}
if (code.includes('icon.innerText="☀️"')) {
  code = code.replace('icon.innerText="☀️"', 'icon.innerHTML=' + sunSvg);
  console.log('Replaced initial theme icon in app.min.js');
}

fs.writeFileSync('app.min.js', code, 'utf8');
console.log('Done updating app.min.js');
