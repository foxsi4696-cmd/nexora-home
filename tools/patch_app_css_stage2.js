const fs = require('fs');

let css = fs.readFileSync('app.css', 'utf8');

const targetHeaderNav = `    /* Top Studio Header */
    header.studio-header {
      height: 48px;
      min-height: 48px;
      background: var(--chrome);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      z-index: 100;
      color: var(--chrome-ink);
    }

    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .logo-mark {
      width: 22px;
      height: 22px;
      border: 1.5px solid var(--chrome-ink);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .logo-mark svg {
      width: 14px;
      height: 14px;
      stroke: var(--col-ivory);
    }

    .brand-title {
      font-family: var(--font-display);
      font-size: 19px;
      font-weight: 700;
      letter-spacing: 2.2px;
      color: var(--chrome-ink);
    }
    .brand-sub {
      font-size: 9px;
      font-weight: 600;
      letter-spacing: 1.6px;
      color: #A69E90;
      text-transform: uppercase;
      margin-left: 2px;
    }

    .project-meta-pill {
      display: flex;
      align-items: center;
      gap: 16px;
      font-size: 11.5px;
      color: #A69E90;
      border-left: 1px solid rgba(255, 255, 255, 0.1);
      border-right: 1px solid rgba(255, 255, 255, 0.1);
      padding: 0 16px;
      height: 26px;
    }
    .project-meta-pill strong {
      color: var(--chrome-ink);
      font-weight: 600;
      margin-left: 4px;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .btn-header {
      background: #36312C;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: var(--radius);
      color: var(--chrome-ink);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 500;
      height: 28px;
      padding: 0 10px;
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      transition: all 0.12s ease;
    }
    .btn-header:hover {
      background: #423C36;
      border-color: rgba(255, 255, 255, 0.2);
    }
    .btn-header.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--chrome-ink);
    }
    .btn-header.primary:hover {
      background: var(--accent-hover);
    }

    /* Main Application Body Layout */
    .app-workspace {
      flex: 1;
      display: flex;
      position: relative;
      overflow: hidden;
    }

    /* Left Icon Navigation Rail */
    aside.nav-rail {
      width: 72px;
      min-width: 72px;
      background: var(--chrome);
      border-right: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 0;
      z-index: 50;
    }

    .rail-items {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
      align-items: center;
    }

    .rail-btn {
      width: 58px;
      height: 52px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      background: transparent;
      border: none;
      border-radius: var(--radius);
      color: #A69E90;
      cursor: pointer;
      transition: all 0.12s ease;
      font-family: var(--font-sans);
    }
    .rail-btn svg {
      width: 18px;
      height: 18px;
      stroke: var(--col-ivory);
    }
    .rail-btn span {
      font-size: 9.5px;
      font-weight: 500;
      letter-spacing: 0.1px;
    }
    .rail-btn:hover {
      background: #36312C;
      color: var(--chrome-ink);
    }
    .rail-btn.active {
      background: #3B352F;
      color: var(--chrome-ink);
      font-weight: 600;
      border-left: 2px solid var(--accent);
    }
    .rail-btn.active svg {
      stroke: var(--chrome-ink);
    }`;

const modernHeaderNav = `    /* Top Studio Header */
    header.studio-header {
      height: 48px;
      min-height: 48px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 16px;
      z-index: 100;
      color: var(--text);
      box-shadow: var(--shadow-sm);
    }

    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .logo-mark {
      width: 26px;
      height: 26px;
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      background: var(--surface-2);
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--accent);
    }
    .logo-mark svg {
      width: 15px;
      height: 15px;
      stroke: var(--accent);
    }

    .brand-title {
      font-family: var(--font-sans);
      font-size: 15px;
      font-weight: 700;
      letter-spacing: 0.5px;
      color: var(--text);
    }
    .brand-sub {
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 1px;
      color: var(--accent);
      text-transform: uppercase;
      margin-left: 4px;
    }

    .project-meta-pill {
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 12px;
      color: var(--text-muted);
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      padding: 4px 14px;
      height: 28px;
    }
    .project-meta-pill strong {
      color: var(--text);
      font-weight: 600;
      margin-left: 4px;
    }
    #header-total-estimate {
      color: var(--accent);
      font-weight: 700;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .btn-header {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: var(--radius-sm);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 11.5px;
      font-weight: 500;
      height: 28px;
      padding: 0 10px;
      display: flex;
      align-items: center;
      gap: 6px;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .btn-header:hover {
      background: var(--border);
      color: var(--text);
    }
    .btn-header.primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #FFFFFF;
      font-weight: 600;
    }
    .btn-header.primary:hover {
      background: var(--accent-hover);
    }

    /* Main Application Body Layout */
    .app-workspace {
      flex: 1;
      display: flex;
      position: relative;
      overflow: hidden;
    }

    /* Left Icon Navigation Rail */
    aside.nav-rail {
      width: 72px;
      min-width: 72px;
      background: var(--surface);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 12px 0;
      z-index: 50;
      box-shadow: var(--shadow-sm);
    }

    .rail-items {
      display: flex;
      flex-direction: column;
      gap: 6px;
      width: 100%;
      align-items: center;
    }

    .rail-btn {
      width: 60px;
      height: 52px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 4px;
      background: transparent;
      border: none;
      border-radius: var(--radius-sm);
      color: var(--text-muted);
      cursor: pointer;
      transition: all 0.15s ease;
      font-family: var(--font-sans);
    }
    .rail-btn svg {
      width: 18px;
      height: 18px;
      stroke: var(--text-muted);
      transition: stroke 0.15s ease;
    }
    .rail-btn span {
      font-size: 10px;
      font-weight: 500;
      letter-spacing: 0.1px;
    }
    .rail-btn:hover {
      background: var(--surface-2);
      color: var(--text);
    }
    .rail-btn:hover svg {
      stroke: var(--text);
    }
    .rail-btn.active {
      background: var(--surface-2);
      color: var(--accent);
      font-weight: 600;
      border-left: 3px solid var(--accent);
    }
    .rail-btn.active svg {
      stroke: var(--accent);
    }`;

// Normalize line breaks for replacement
css = css.replace(/\r\n/g, '\n');
const normTarget = targetHeaderNav.replace(/\r\n/g, '\n');

if (css.includes(normTarget)) {
  css = css.replace(normTarget, modernHeaderNav);
  console.log('Successfully replaced desktop Header & Nav-Rail styles in app.css');
} else {
  console.warn('Target desktop Header & Nav-Rail styles not found directly, checking partial');
}

// Mobile bottom nav styling
css = css.replace(
  'border-top: 1px solid rgba(255, 255, 255, 0.12) !important;\n        background: var(--chrome) !important;\n        box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.35) !important;',
  'border-top: 1px solid var(--border) !important;\n        background: var(--surface) !important;\n        box-shadow: var(--shadow-md) !important;'
);

css = css.replace(
  '.rail-btn.active {\n        border-left: none !important;\n        background: #3B352F !important;\n        border-bottom: 2px solid var(--accent) !important;\n        color: var(--chrome-ink) !important;',
  '.rail-btn.active {\n        border-left: none !important;\n        background: var(--surface-2) !important;\n        border-bottom: 2px solid var(--accent) !important;\n        color: var(--accent) !important;'
);

fs.writeFileSync('app.css', css, 'utf8');

// Build minified css
let minCss = css.replace(/\/\*[\s\S]*?\*\//g, '')
               .replace(/\s*([\{\};:,>~+])\s*/g, '$1')
               .replace(/\s+/g, ' ')
               .trim();
fs.writeFileSync('app.min.css', minCss, 'utf8');
console.log('Generated updated app.min.css');
