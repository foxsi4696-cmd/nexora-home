const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

// 1. Hide desktop style bar: id="style-presets-bar"
html = html.replace('<div class="style-presets-bar" id="style-presets-bar">', '<div class="style-presets-bar" id="style-presets-bar" style="display:none !important;">');

// 2. Hide mobile palette button wrap:
html = html.replace('<div class="mobile-dropdown-wrap">\r\n            <button class="mobile-round-fab" id="btn-mobile-palette-toggle"', '<div class="mobile-dropdown-wrap" style="display:none !important;">\r\n            <button class="mobile-round-fab" id="btn-mobile-palette-toggle"');
html = html.replace('<div class="mobile-dropdown-wrap">\n            <button class="mobile-round-fab" id="btn-mobile-palette-toggle"', '<div class="mobile-dropdown-wrap" style="display:none !important;">\n            <button class="mobile-round-fab" id="btn-mobile-palette-toggle"');

fs.writeFileSync('index.html', html, 'utf8');
console.log('index.html updated successfully');
