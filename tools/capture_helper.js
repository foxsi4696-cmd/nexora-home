const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const edge = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const screensDir = path.join(__dirname, '..', 'screenshots');
if (!fs.existsSync(screensDir)) {
  fs.mkdirSync(screensDir, { recursive: true });
}

async function capture(name, width, height, url = 'http://127.0.0.1:8080/?screen=3d') {
  const outPath = path.join(screensDir, name);
  const tempProfile = path.join(os.tmpdir(), `edge_prof_${Date.now()}_${Math.random().toString(36).substring(7)}`);
  console.log(`Capturing ${name} (${width}x${height})...`);
  const cmd = `"${edge}" --headless --hide-scrollbars --disable-gpu --user-data-dir="${tempProfile}" --window-size=${width},${height} --virtual-time-budget=4000 --screenshot="${outPath}" "${url}"`;
  execSync(cmd, { stdio: 'inherit' });
  const size = fs.existsSync(outPath) ? fs.statSync(outPath).size : 0;
  console.log(`[OK] Saved ${name}: ${size} bytes`);
  try {
    if (fs.existsSync(tempProfile)) fs.rmSync(tempProfile, { recursive: true, force: true });
  } catch(e) {}
  return outPath;
}

async function run() {
  const stage = process.argv[2] || 'stage1';
  await capture(`${stage}_1280x800.png`, 1280, 800);
  await capture(`${stage}_390x844.png`, 390, 844);
  console.log(`Done capturing screenshots for ${stage}`);
}

run();
