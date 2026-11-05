const fs = require('fs');
let s = fs.readFileSync('index.html', 'utf8');
s = s.replace('<script src="vendor/supabase.min.js" defer></script>', '<script src="vendor/supabase.min.js"></script>');
fs.writeFileSync('index.html', s, 'utf8');
console.log('Restored verbatim script tag for supabase.min.js');
