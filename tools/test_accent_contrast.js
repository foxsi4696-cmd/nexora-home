'use strict';
/**
 * tools/test_accent_contrast.js
 * WCAG AA Contrast Checker for NEXORA HOME dark-green accent palette.
 * Verifies contrast ratios for all critical color pairs in both themes.
 * Pass: all ratios meet WCAG AA (4.5:1 for normal text, 3.0:1 for large/UI).
 */

let passed = 0;
let failed = 0;

// sRGB channel linearisation
function toLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

// Relative luminance per WCAG 2.x
function luminance(r, g, b) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

// Contrast ratio
function contrast(lum1, lum2) {
  const lighter = Math.max(lum1, lum2);
  const darker  = Math.min(lum1, lum2);
  return (lighter + 0.05) / (darker + 0.05);
}

// Parse hex string #RRGGBB → {r,g,b}
function hex(h) {
  const s = h.replace('#', '');
  return {
    r: parseInt(s.slice(0, 2), 16),
    g: parseInt(s.slice(2, 4), 16),
    b: parseInt(s.slice(4, 6), 16)
  };
}

function lumHex(h) {
  const { r, g, b } = hex(h);
  return luminance(r, g, b);
}

// Alpha blend: fg over bg (alpha = 0..1)
function blendAlpha(fg, bg, a) {
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a))
  };
}

function lumAlpha(fgHex, bgHex, alpha) {
  const fg = hex(fgHex);
  const bg = hex(bgHex);
  const blended = blendAlpha(fg, bg, alpha);
  return luminance(blended.r, blended.g, blended.b);
}

function check(label, ratio, minRatio) {
  const r = ratio.toFixed(2);
  if (ratio >= minRatio) {
    console.log(`  ✓ PASS: ${label} → ${r}:1 (min ${minRatio}:1)`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${label} → ${r}:1 (min ${minRatio}:1) ← BELOW WCAG AA`);
    failed++;
  }
}

console.log('=== WCAG AA Contrast Check — NEXORA HOME Dark-Green Palette ===\n');

// ───────── DARK THEME ─────────
console.log('--- Dark Theme ---');

// 1. White text on --accent (#1E7F55) — primary buttons
{
  const fg = lumHex('#F8FAF8');  // --text-on-accent
  const bg = lumHex('#1E7F55');  // --accent dark
  check('--text-on-accent (#F8FAF8) on --accent (#1E7F55) [dark buttons]', contrast(fg, bg), 4.5);
}

// 2. --accent-text (#4CC38A) on --surface (#171E26) — icons, links
{
  const fg = lumHex('#4CC38A');
  const bg = lumHex('#171E26');
  check('--accent-text (#4CC38A) on --surface (#171E26) [dark icons/links]', contrast(fg, bg), 4.5);
}

// 3. --text (#E8EDF2) on --surface (#171E26) — body text
{
  const fg = lumHex('#E8EDF2');
  const bg = lumHex('#171E26');
  check('--text (#E8EDF2) on --surface (#171E26) [dark body]', contrast(fg, bg), 4.5);
}

// 4. --text (#E8EDF2) on --accent-soft (rgba 76,195,138,0.14 on #171E26 bg)
{
  const fg = lumHex('#E8EDF2');
  const bg = lumAlpha('#4CC38A', '#171E26', 0.14);
  check('--text (#E8EDF2) on --accent-soft [dark hover bg]', contrast(fg, bg), 4.5);
}

// 5. --accent-2 (#C9A24B) on --surface (#171E26) — gold labels (large UI)
{
  const fg = lumHex('#C9A24B');
  const bg = lumHex('#171E26');
  check('--accent-2 (#C9A24B) on --surface (#171E26) [dark gold, UI text]', contrast(fg, bg), 3.0);
}

console.log('');

// ───────── LIGHT THEME ─────────
console.log('--- Light Theme ---');

// 6. White text on --accent (#166B45) — primary buttons
{
  const fg = lumHex('#F8FAF8');  // --text-on-accent
  const bg = lumHex('#166B45');  // --accent light
  check('--text-on-accent (#F8FAF8) on --accent (#166B45) [light buttons]', contrast(fg, bg), 4.5);
}

// 7. --accent-text (#166B45) on --surface (#FAFBF9) — links, icons
{
  const fg = lumHex('#166B45');
  const bg = lumHex('#FAFBF9');
  check('--accent-text (#166B45) on --surface (#FAFBF9) [light icons/links]', contrast(fg, bg), 4.5);
}

// 8. --text (#0F172A) on --surface (#FAFBF9) — body text
{
  const fg = lumHex('#0F172A');
  const bg = lumHex('#FAFBF9');
  check('--text (#0F172A) on --surface (#FAFBF9) [light body]', contrast(fg, bg), 4.5);
}

// 9. --accent-text (#166B45) on --bg (#F4F6F4) — links on page bg
{
  const fg = lumHex('#166B45');
  const bg = lumHex('#F4F6F4');
  check('--accent-text (#166B45) on --bg (#F4F6F4) [light page bg]', contrast(fg, bg), 4.5);
}

// 10. --accent-2 (#9C7832) on --surface (#FAFBF9) — gold labels (large UI)
{
  const fg = lumHex('#9C7832');
  const bg = lumHex('#FAFBF9');
  check('--accent-2 (#9C7832) on --surface (#FAFBF9) [light gold, UI text]', contrast(fg, bg), 3.0);
}

console.log('');
console.log(`=== Results: ${passed} passed, ${failed} failed ===`);

if (failed > 0) {
  process.exit(1);
}
