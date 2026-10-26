/**
 * fix_catalog_image_paths.js
 * Fixes "image": "assets/thumbs/.jpg" → "image": "assets/thumbs/<id>.jpg"
 * in nexora-data.js catalog entries.
 */
const fs = require('fs');

let content = fs.readFileSync('nexora-data.js', 'utf8');

// Find catalog array entries with broken image paths and fix them
// Pattern: look for "id": "<id>" followed by (within ~500 chars) "image": "assets/thumbs/.jpg"
// Strategy: parse each catalog entry and fix image = assets/thumbs/<id>.jpg

let fixed = 0;
content = content.replace(
  /("id"\s*:\s*"([^"]+)"[\s\S]{0,600}?"image"\s*:\s*"assets\/thumbs\/\.jpg")/g,
  (match, full, id) => {
    fixed++;
    return full.replace('"image": "assets/thumbs/.jpg"', `"image": "assets/thumbs/${id}.jpg"`);
  }
);

console.log(`Fixed ${fixed} catalog image paths`);
fs.writeFileSync('nexora-data.js', content, 'utf8');

// Verify
const lines = content.split('\n');
const broken = lines.filter(l => l.includes('"image": "assets/thumbs/.jpg"'));
console.log(`Remaining broken paths: ${broken.length}`);

// Show sample fixed
const fixed_lines = lines.filter(l => l.includes('assets/thumbs/') && !l.includes('/.jpg'));
console.log(`Sample fixed paths (first 5):`);
fixed_lines.slice(0, 5).forEach(l => console.log(' ', l.trim()));
