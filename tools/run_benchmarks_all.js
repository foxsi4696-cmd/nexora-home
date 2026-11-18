const { execSync } = require('child_process');
const path = require('path');

const preSamplesDir = path.resolve(__dirname, '..', '..', 'temp_pre_samples');
const currentDir = path.resolve(__dirname, '..');

function run(targetDir, label) {
  console.log(`\n=== Running benchmark for ${label} ===`);
  const results = [];
  for (let i = 1; i <= 3; i++) {
    console.log(`[${label}] Run ${i} of 3...`);
    try {
      const out = execSync(`node tools/benchmark_load.js "${targetDir}"`, { encoding: 'utf8', timeout: 60000 });
      // Find the last line of JSON output
      const lines = out.trim().split('\n');
      const jsonLine = lines.reverse().find(l => l.startsWith('{'));
      const parsed = JSON.parse(jsonLine);
      console.log(`  Result:`, parsed);
      results.push(parsed);
    } catch(e) {
      console.error(`  Run ${i} failed:`, e.message);
    }
    // Brief sleep
    execSync('node -e "setTimeout(()=>{}, 2000)"');
  }
  return results;
}

const pre = run(preSamplesDir, 'PRE-SAMPLES (backup/pre-samples)');
const curr = run(currentDir, 'CURRENT VERSION');

console.log('\n\n================ FINAL RESULTS ================');
console.log('PRE-SAMPLES:', JSON.stringify(pre, null, 2));
console.log('CURRENT:', JSON.stringify(curr, null, 2));
