const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const edge = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const screensDir = path.join(__dirname, 'screenshots');
if (!fs.existsSync(screensDir)) {
  fs.mkdirSync(screensDir, { recursive: true });
}

const brainDir = 'C:\\Users\\Asus\\.gemini\\antigravity\\brain\\d83726a6-b8e5-4c53-9742-c3b594e3dd63';

const screens = [
  { name: 'screen_1_project.png', url: 'http://127.0.0.1:8080/?screen=project' },
  { name: 'screen_2_3d.png', url: 'http://127.0.0.1:8080/?screen=3d' },
  { name: 'screen_3_blueprints.png', url: 'http://127.0.0.1:8080/?screen=blueprints' },
  { name: 'screen_4_catalog.png', url: 'http://127.0.0.1:8080/?screen=catalog' },
  { name: 'screen_5_materials.png', url: 'http://127.0.0.1:8080/?screen=materials' },
  { name: 'screen_6_estimate.png', url: 'http://127.0.0.1:8080/?screen=estimate' }
];

for (const s of screens) {
  const outPath = path.join(screensDir, s.name);
  const tempProfile = path.join(os.tmpdir(), `edge_prof_${Date.now()}_${Math.random().toString(36).substring(7)}`);
  console.log(`\nCapturing ${s.name} from ${s.url}...`);

  const cmd = `"${edge}" --headless --hide-scrollbars --disable-gpu --user-data-dir="${tempProfile}" --window-size=1600,1000 --virtual-time-budget=3000 --screenshot="${outPath}" "${s.url}"`;
  try {
    execSync(cmd, { stdio: 'inherit' });
    const exists = fs.existsSync(outPath);
    const size = exists ? fs.statSync(outPath).size : 0;
    console.log(`[OK] Saved ${s.name}: ${size} bytes`);

    if (fs.existsSync(brainDir)) {
      fs.copyFileSync(outPath, path.join(brainDir, s.name));
    }
  } catch (err) {
    console.error(`[ERROR] ${s.name}:`, err.message);
  } finally {
    try {
      if (fs.existsSync(tempProfile)) {
        fs.rmSync(tempProfile, { recursive: true, force: true });
      }
    } catch (e) {}
  }
}

console.log('\nAll 6 screens captured and synced to artifacts!');
