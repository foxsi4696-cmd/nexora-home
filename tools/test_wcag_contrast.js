/**
 * Automated WCAG 2.1 Contrast Ratio Verification for NEXORA HOME Design Tokens
 */

function hexToRgb(hex) {
  hex = hex.replace('#', '');
  if (hex.length === 3) {
    hex = hex.split('').map(c => c + c).join('');
  }
  const num = parseInt(hex, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255
  };
}

function getLuminance(rgb) {
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrast(hex1, hex2) {
  const l1 = getLuminance(hexToRgb(hex1));
  const l2 = getLuminance(hexToRgb(hex2));
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const darkTokens = {
  bg: '#0F1419',
  surface: '#171E26',
  surface2: '#1E2733',
  border: '#263140',
  text: '#E8EDF2',
  textMuted: '#93A1B3',
  accent: '#1E7F55',
  accent2: '#4CC38A',
  danger: '#F2646B',
  warning: '#F5B544',
  success: '#4ADE80'
};

const lightTokens = {
  bg: '#F6F8FA',
  surface: '#FFFFFF',
  surface2: '#EEF2F6',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#5B6B80',
  accent: '#2563EB',
  accent2: '#0EA5A4',
  danger: '#F2646B',
  warning: '#F5B544',
  success: '#4ADE80'
};

const tests = [
  // Dark Theme
  { theme: 'Dark', pair: 'text on bg', c1: darkTokens.text, c2: darkTokens.bg, minRatio: 4.5 },
  { theme: 'Dark', pair: 'text on surface', c1: darkTokens.text, c2: darkTokens.surface, minRatio: 4.5 },
  { theme: 'Dark', pair: 'text on surface-2', c1: darkTokens.text, c2: darkTokens.surface2, minRatio: 4.5 },
  { theme: 'Dark', pair: 'text-muted on bg', c1: darkTokens.textMuted, c2: darkTokens.bg, minRatio: 4.5 },
  { theme: 'Dark', pair: 'text-muted on surface', c1: darkTokens.textMuted, c2: darkTokens.surface, minRatio: 4.5 },
  { theme: 'Dark', pair: 'text-muted on surface-2', c1: darkTokens.textMuted, c2: darkTokens.surface2, minRatio: 4.5 },
  { theme: 'Dark', pair: 'accent on bg (UI components / large text)', c1: darkTokens.accent, c2: darkTokens.bg, minRatio: 3.0 },
  { theme: 'Dark', pair: 'accent on surface', c1: darkTokens.accent, c2: darkTokens.surface, minRatio: 3.0 },

  // Light Theme
  { theme: 'Light', pair: 'text on bg', c1: lightTokens.text, c2: lightTokens.bg, minRatio: 4.5 },
  { theme: 'Light', pair: 'text on surface', c1: lightTokens.text, c2: lightTokens.surface, minRatio: 4.5 },
  { theme: 'Light', pair: 'text on surface-2', c1: lightTokens.text, c2: lightTokens.surface2, minRatio: 4.5 },
  { theme: 'Light', pair: 'text-muted on bg', c1: lightTokens.textMuted, c2: lightTokens.bg, minRatio: 4.5 },
  { theme: 'Light', pair: 'text-muted on surface', c1: lightTokens.textMuted, c2: lightTokens.surface, minRatio: 4.5 },
  { theme: 'Light', pair: 'text-muted on surface-2', c1: lightTokens.textMuted, c2: lightTokens.surface2, minRatio: 4.5 },
  { theme: 'Light', pair: 'accent on surface', c1: lightTokens.accent, c2: lightTokens.surface, minRatio: 4.5 },
  { theme: 'Light', pair: 'accent on bg', c1: lightTokens.accent, c2: lightTokens.bg, minRatio: 4.5 }
];

console.log('=== WCAG 2.1 AA DESIGN TOKEN CONTRAST AUDIT ===\n');
let allPassed = true;
for (const t of tests) {
  const ratio = getContrast(t.c1, t.c2);
  const passed = ratio >= t.minRatio;
  if (!passed) allPassed = false;
  const status = passed ? '✓ PASS' : '✗ FAIL';
  console.log(`${status} [${t.theme}] ${t.pair} (${t.c1} vs ${t.c2}): ${ratio.toFixed(2)}:1 (required >= ${t.minRatio}:1)`);
}

console.log('\n===============================================');
if (allPassed) {
  console.log('ALL WCAG AA TOKEN CONTRAST CHECKS PASSED (16/16)');
} else {
  console.error('SOME CONTRAST CHECKS FAILED');
  process.exit(1);
}
