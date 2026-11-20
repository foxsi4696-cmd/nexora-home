const { execSync } = require('child_process');
const path = require('path');

const currentDir = path.resolve(__dirname, '..');

console.log('=== Running 3x Fast 3G load benchmark on OPTIMIZED version ===');
const results = [];
for (let i = 1; i <= 3; i++) {
  console.log(`Run ${i} of 3...`);
  try {
    const out = execSync(`node tools/benchmark_load.js "${currentDir}"`, { encoding: 'utf8', timeout: 60000 });
    const lines = out.trim().split('\n');
    const jsonLine = lines.reverse().find(l => l.startsWith('{'));
    const parsed = JSON.parse(jsonLine);
    console.log(`  Result:`, parsed);
    results.push(parsed);
  } catch(e) {
    console.error(`  Run ${i} failed:`, e.message);
  }
  execSync('node -e "setTimeout(()=>{}, 2000)"');
}

console.log('\nOPTIMIZED CURRENT SUMMARY:', JSON.stringify(results, null, 2));
