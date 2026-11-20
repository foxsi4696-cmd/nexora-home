/**
 * Stage 3 — patch app.js: replace display emojis with SVG / clean text
 * Run: node tools/apply_stage3_appjs.js
 */
const fs = require('fs');

function patchFile(path) {
  let c = fs.readFileSync(path, 'utf8');
  const before = c;

  // 1. Gizmo space toggle label (line 484)
  c = c.replace(
    "badge.innerText = next === 'world' ? '🌐 Мир' : '📦 Объект'",
    "badge.innerHTML = next === 'world' ? '<svg width=\"11\" height=\"11\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"2\" y1=\"12\" x2=\"22\" y2=\"12\"/><path d=\"M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z\"/></svg> Мир' : '<svg width=\"11\" height=\"11\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z\"/></svg> Объект'"
  );

  // 2. Toast messages — replace emoji with clean text
  c = c.replace(
    /showToast\(`📸 4K Снимок/g,
    'showToast(`4K Снимок'
  );
  c = c.replace(
    /showToast\('📏 Линейка:/g,
    "showToast('Линейка:"
  );
  c = c.replace(
    /showToast\(`📏 Расстояние:/g,
    'showToast(`Расстояние:'
  );
  c = c.replace(
    /badge\.innerHTML = `📏 /g,
    'badge.innerHTML = `📐 '
  );
  // keep 📐 as measurement icon in badge (non-emoji context is fine, but clean it too)
  c = c.replace(
    /badge\.innerHTML = `📐 /g,
    "badge.innerHTML = '<svg width=\"11\" height=\"11\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\"><path d=\"M21.3 8.7l-6-6a1 1 0 0 0-1.4 0l-11 11a1 1 0 0 0 0 1.4l6 6a1 1 0 0 0 1.4 0l11-11a1 1 0 0 0 0-1.4z\"/></svg> `+"
  );

  c = c.replace(
    /showToast\(`✨ Применён стиль/g,
    'showToast(`Применён стиль'
  );

  // 3. Ergonomics — door icon in HTML string (line 2771)
  c = c.replace(
    '<div style="font-size:24px; margin-bottom:8px;">🚪</div>',
    '<div style="margin-bottom:8px;"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--text-muted)" stroke-width="1.5"><path d="M3 21h18"/><path d="M3 7v14h4V7z"/><path d="M17 7v14"/><path d="M7 7h10a2 2 0 0 0-2-2H9a2 2 0 0 0-2 2z"/><circle cx="15" cy="14" r="1"/></svg></div>'
  );

  // 4. typeIcons map — replace emoji with simple string labels (used in inspector badge)
  c = c.replace(
    /wall:\s*'🧱',/,
    "wall: 'W',"
  );
  c = c.replace(
    /ceiling:\s*'🏢',/,
    "ceiling: 'C',"
  );
  c = c.replace(
    /slab:\s*'🏢',/,
    "slab: 'S',"
  );
  c = c.replace(
    /cube:\s*'📦',/,
    "cube: 'B',"
  );
  c = c.replace(
    /column:\s*'🏛️'/,
    "column: 'P'"
  );
  // customIconEl.innerText fallback
  c = c.replace(
    "customIconEl.innerText = typeIcons[type] || '📐'",
    "customIconEl.innerText = typeIcons[type] || '·'"
  );

  // 5. Groups in room list (line 6454-6461)
  c = c.replace(
    "wall: { title: 'Стены', icon: '🧱', items: [] }",
    "wall: { title: 'Стены', icon: '', items: [] }"
  );
  c = c.replace(
    "ceiling: { title: 'Перекрытия', icon: '🏢', items: [] }",
    "ceiling: { title: 'Перекрытия', icon: '', items: [] }"
  );
  c = c.replace(
    "column: { title: 'Колонны', icon: '🏛️', items: [] }",
    "column: { title: 'Колонны', icon: '', items: [] }"
  );
  c = c.replace(
    "cube: { title: 'Кубы', icon: '📦', items: [] }",
    "cube: { title: 'Кубы', icon: '', items: [] }"
  );
  c = c.replace(
    "door: { title: 'Двери', icon: '🚪', items: [] }",
    "door: { title: 'Двери', icon: '', items: [] }"
  );
  c = c.replace(
    "furniture: { title: 'Мебель', icon: '🛋️', items: [] }",
    "furniture: { title: 'Мебель', icon: '', items: [] }"
  );

  // 6. Room/floor label (line 6607)
  c = c.replace(
    '📍 1-й этаж (отм. 0.000)',
    '1-й этаж (отм. 0.000)'
  );

  // 7. Eye icon for visibility toggle (line 6629)
  c = c.replace(
    /\$\{isHidden \? '👁️‍🗨️' : '👁️'\}/g,
    '${isHidden ? \'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>\' : \'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>\'}'
  );

  // 8. Lock icon (line 6632)
  c = c.replace(
    /\$\{isLocked \? '🔒' : '🔓'\}/g,
    '${isLocked ? \'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>\' : \'<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>\'}'
  );

  // 9. Disclaimer badge emoji (sample card)
  c = c.replace(
    /⚠️ \$\{s\.disclaimer/g,
    '${s.disclaimer'
  );

  // 10. Open project button emoji
  c = c.replace(
    '📂 Открыть как свой проект',
    'Открыть как свой проект'
  );

  // 11. Genplan button emoji
  c = c.replace(
    '🗺️ Генплан',
    'Генплан'
  );

  // 12. SVG text element with 📋 (line 4691 - SVG internal text emoji)
  c = c.replace(
    '<text y="-20" font-family="var(--font-sans)" font-size="28" fill="var(--text-muted)">📋</text>',
    '<text y="-20" font-family="var(--font-sans)" font-size="10" fill="var(--text-muted)">план</text>'
  );

  if (c === before) {
    console.log(path + ': WARNING — no changes made. Check if patterns already patched.');
  } else {
    fs.writeFileSync(path, c, 'utf8');
    console.log(path + ': patched successfully');
  }
}

patchFile('app.js');
// Also patch minified version
patchFile('app.min.js');
