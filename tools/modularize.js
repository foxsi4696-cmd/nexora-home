const fs = require('fs');

let html = fs.readFileSync('index.html', 'utf8');

// 1. Replace <style> in <head>
const headEnd = html.indexOf('</head>');
const styleStart = html.indexOf('<style>');
const styleEnd = html.indexOf('</style>');

if (styleStart !== -1 && styleStart < headEnd) {
  html = html.substring(0, styleStart) + '<link rel="stylesheet" href="app.css">' + html.substring(styleEnd + '</style>'.length);
  console.log('Successfully replaced head style with app.css link');
} else {
  console.log('Warning: could not locate head style');
}

// 2. Replace large inline script
const lastScriptClose = html.lastIndexOf('</script>');
const prevScriptClose = html.lastIndexOf('</script>', lastScriptClose - 1);
const mainScriptOpen = html.lastIndexOf('<script>', prevScriptClose);

if (mainScriptOpen !== -1) {
  html = html.substring(0, mainScriptOpen) + '<script src="app.js"></script>' + html.substring(prevScriptClose + '</script>'.length);
  console.log('Successfully replaced main inline script with app.js script tag');
} else {
  console.log('Warning: could not locate main script');
}

fs.writeFileSync('index.html', html, 'utf8');
console.log('Updated index.html. New size: ' + html.length + ' bytes.');
