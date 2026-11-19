'use strict';
/**
 * tools/test_ui_overflow_crawl.js
 * Comprehensive UI Overflow and Layout Audit Crawler for NEXORA HOME.
 * Traverses screens, panels, sheets and states across 11 viewports in Light & Dark themes.
 * Validates WCAG AA, bounds, text clipping, empty buttons, emojis, touch targets, and overlaps.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const WebSocket = require('ws');

const INVENTORY_PATH = path.join(__dirname, 'ui_inventory.json');
const INVENTORY = JSON.parse(fs.readFileSync(INVENTORY_PATH, 'utf8'));

const EDGE_PATH = fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe')
  ? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  : 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe';

const PORT = 9224;
const USER_DATA_DIR = path.join(process.env.TEMP || 'C:\\Temp', 'edge_crawl_' + Date.now());

// Viewport sizes as requested:
// 360, 390, 412, 768, 810, 1024, 1280, 1440, 1920 plus 844x390 and 915x412
const VIEWPORTS = [
  { w: 360, h: 640, label: '360x640', touch: true },
  { w: 390, h: 844, label: '390x844', touch: true },
  { w: 412, h: 915, label: '412x915', touch: true },
  { w: 768, h: 1024, label: '768x1024', touch: true },
  { w: 810, h: 1080, label: '810x1080', touch: true },
  { w: 1024, h: 768, label: '1024x768', touch: false },
  { w: 1280, h: 800, label: '1280x800', touch: false },
  { w: 1440, h: 900, label: '1440x900', touch: false },
  { w: 1920, h: 1080, label: '1920x1080', touch: false },
  { w: 844, h: 390, label: '844x390', touch: true },
  { w: 915, h: 412, label: '915x412', touch: true }
];

const THEMES = ['dark', 'light'];

const SCREENS = [
  { id: 'screen-view-project', name: 'Главная (Проекты)', subtab: 'projects' },
  { id: 'screen-view-project', name: 'Главная (Примеры)', subtab: 'samples' },
  { id: 'screen-view-project', name: 'Главная (Паспорт)', subtab: 'passport' },
  { id: 'screen-view-3d', name: '3D Редактор' },
  { id: 'screen-view-catalog', name: 'Каталог' },
  { id: 'screen-view-estimate', name: 'Смета' },
  { id: 'screen-view-blueprints', name: 'Чертежи' },
  { id: 'screen-view-materials', name: 'Материалы' },
  { id: 'screen-view-prices', name: 'Цены и поставщики' }
];

const allViolations = [];

function recordViolation(category, screen, theme, viewport, detail) {
  allViolations.push({ category, screen, theme, viewport: viewport.label, detail });
  console.log(`  ❌ [${category.toUpperCase()}] [${screen}] (${theme}, ${viewport.label}): ${detail}`);
}

async function main() {
  console.log('=== STARTING AUTOMATED UI OVERFLOW CRAWLER ===');
  console.log(`Viewports: ${VIEWPORTS.length} | Themes: ${THEMES.length} | Screens: ${SCREENS.length}\n`);

  const edgeProc = spawn(EDGE_PATH, [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-gpu',
    '--window-size=1280,800',
    `--user-data-dir=${USER_DATA_DIR}`,
    'http://127.0.0.1:8080/'
  ]);

  function cleanup() {
    try {
      if (edgeProc && edgeProc.pid) process.kill(edgeProc.pid);
    } catch (e) {}
  }
  process.on('exit', cleanup);

  let wsUrl = null;
  for (let retry = 0; retry < 30; retry++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json`);
      const tabs = await res.json();
      const pageTab = tabs.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (pageTab) {
        wsUrl = pageTab.webSocketDebuggerUrl;
        break;
      }
    } catch (e) {}
    await new Promise(r => setTimeout(r, 200));
  }

  if (!wsUrl) {
    console.error('Fatal: Failed to connect to Edge CDP at port', PORT);
    cleanup();
    process.exit(1);
  }

  const ws = new WebSocket(wsUrl);
  await new Promise(r => ws.once('open', r));

  let reqId = 1;
  function sendCDP(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = reqId++;
      const handler = (data) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.id === id) {
            ws.removeListener('message', handler);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          }
        } catch (e) { reject(e); }
      };
      ws.on('message', handler);
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  await sendCDP('Runtime.enable');
  await sendCDP('Page.enable');
  await sendCDP('DOM.enable');

  // Wait 2.5s for initial page load and Three.js initialization
  await new Promise(r => setTimeout(r, 2500));

  for (const theme of THEMES) {
    console.log(`\n========================================`);
    console.log(`--- TESTING THEME: ${theme.toUpperCase()} ---`);
    console.log(`========================================`);

    // Set theme
    await sendCDP('Runtime.evaluate', {
      expression: `
        if ('${theme}' === 'dark') {
          document.documentElement.classList.add('dark-theme');
          document.body.classList.add('dark-theme');
          localStorage.setItem('nexora_theme', 'dark');
        } else {
          document.documentElement.classList.remove('dark-theme');
          document.body.classList.remove('dark-theme');
          localStorage.setItem('nexora_theme', 'light');
        }
        if (typeof applyTheme3DBackground === 'function') applyTheme3DBackground();
      `
    });
    await new Promise(r => setTimeout(r, 200));

    for (const vp of VIEWPORTS) {
      console.log(`\nTesting Viewport: ${vp.label} (touch: ${vp.touch})`);

      await sendCDP('Emulation.setDeviceMetricsOverride', {
        width: vp.w,
        height: vp.h,
        deviceScaleFactor: 1,
        mobile: vp.touch
      });
      await sendCDP('Emulation.setVisibleSize', { width: vp.w, height: vp.h });
      await new Promise(r => setTimeout(r, 150));

      for (const scr of SCREENS) {
        // Switch to target screen
        await sendCDP('Runtime.evaluate', {
          expression: `
            (() => {
              const scrId = '${scr.id}';
              const sKey = scrId.replace('screen-view-', '');
              if (typeof switchNavScreen === 'function') {
                switchNavScreen(sKey);
              } else {
                document.querySelectorAll('.screen-panel').forEach(p => p.classList.remove('active'));
                const el = document.getElementById(scrId);
                if (el) el.classList.add('active');
              }
              ${scr.subtab ? `if (typeof switchProjectSubTab === 'function') switchProjectSubTab('${scr.subtab}');` : ''}
            })()
          `
        });
        await new Promise(r => setTimeout(r, 150));

        // Evaluate audit in the browser context
        const auditRes = await sendCDP('Runtime.evaluate', {
          expression: `
            (() => {
              const W = window.innerWidth;
              const H = window.innerHeight;
              const isTouch = ${vp.touch};
              const scrName = '${scr.name}';
              const issues = [];

              // (a) Check Horizontal Scroll
              const docScrollW = document.documentElement.scrollWidth;
              const bodyScrollW = document.body.scrollWidth;
              if (docScrollW > W + 1 || bodyScrollW > W + 1) {
                issues.push({
                  rule: 'horizontal_scroll',
                  detail: 'Page has horizontal scroll: docScrollW=' + docScrollW + ', bodyScrollW=' + bodyScrollW + ' > innerWidth=' + W
                });
              }

              // (b) Check Element Bounding Rects (overflow beyond screen)
              const activePanel = document.getElementById('${scr.id}');
              if (activePanel) {
                const elements = activePanel.querySelectorAll('*');
                elements.forEach(el => {
                  const style = window.getComputedStyle(el);
                  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return;
                  const rect = el.getBoundingClientRect();
                  if (rect.width === 0 || rect.height === 0) return;

                  // Visible element extends past right edge of window
                  if (rect.right > W + 2) {
                    // Check if parent is an intentionally scrollable container
                    let scrollableParent = false;
                    let p = el.parentElement;
                    while (p && p !== activePanel) {
                      const pStyle = window.getComputedStyle(p);
                      if (pStyle.overflowX === 'auto' || pStyle.overflowX === 'scroll') {
                        scrollableParent = true;
                        break;
                      }
                      p = p.parentElement;
                    }
                    if (!scrollableParent) {
                      const idCls = (el.id ? '#' + el.id : '') + (el.className ? '.' + el.className.split(' ').slice(0, 2).join('.') : '');
                      issues.push({
                        rule: 'element_overflow',
                        detail: el.tagName.toLowerCase() + idCls + ' right edge (' + Math.round(rect.right) + 'px) overflows screen width (' + W + 'px)'
                      });
                    }
                  }
                });

                // (b.2) Check card overflow: child sticking out of its card
                const cards = activePanel.querySelectorAll('.card, .est-top-summary, .estimate-wrapper, .cat-product-card, .mat-swatch-card, .dims-table');
                cards.forEach(card => {
                  const cardRect = card.getBoundingClientRect();
                  if (cardRect.width === 0) return;
                  const children = card.querySelectorAll('.est-total-num, .val-mono, .obj-title-text, h1, h2, h3');
                  children.forEach(child => {
                    const cRect = child.getBoundingClientRect();
                    if (cRect.right > cardRect.right + 2) {
                      issues.push({
                        rule: 'card_overflow',
                        detail: child.className + ' right (' + Math.round(cRect.right) + 'px) overflows parent card right (' + Math.round(cardRect.right) + 'px)'
                      });
                    }
                  });
                });
              }

              // (c) Text clipping & multiline header width ratio
              const textNodes = activePanel ? activePanel.querySelectorAll('.est-total-num, .est-grand-total, .project-meta-pill strong, .badge-dim') : [];
              textNodes.forEach(t => {
                if (t.scrollWidth > t.clientWidth + 1) {
                  issues.push({
                    rule: 'text_clipped',
                    detail: (t.id ? '#' + t.id : t.className) + ' text clipped: scrollWidth=' + t.scrollWidth + ' > clientWidth=' + t.clientWidth
                  });
                }
              });

              // Check multiline headers: column width >= 40% of parent container
              if (activePanel) {
                const headers = activePanel.querySelectorAll('h1, h2, .heading-display');
                headers.forEach(h => {
                  const hRect = h.getBoundingClientRect();
                  const pRect = h.parentElement ? h.parentElement.getBoundingClientRect() : null;
                  if (pRect && pRect.width > 60 && hRect.width > 0) {
                    const ratio = hRect.width / pRect.width;
                    if (ratio < 0.40) {
                      issues.push({
                        rule: 'header_crushed',
                        detail: h.tagName + ' width ratio ' + (ratio * 100).toFixed(1) + '% < 40% of parent container'
                      });
                    }
                  }
                });
              }

              // (d) Empty buttons and Emojis
              const buttons = document.querySelectorAll('button, .btn-header, .rail-btn, .mode-pill-btn, .est-opt-pill, .cad-sheet-pill');
              buttons.forEach(btn => {
                const style = window.getComputedStyle(btn);
                if (style.display === 'none' || style.visibility === 'hidden') return;
                const rect = btn.getBoundingClientRect();
                if (rect.width === 0 && rect.height === 0) return;

                // Check empty button: no text and no visible svg / img
                const hasSvg = !!btn.querySelector('svg, img');
                const textContent = (btn.textContent || '').trim();
                if (!hasSvg && textContent.length === 0) {
                  issues.push({
                    rule: 'empty_button',
                    detail: 'Empty button without icon and text: ' + (btn.id ? '#' + btn.id : btn.className)
                  });
                } else if (hasSvg && textContent.length === 0) {
                  // If button has SVG, ensure SVG is not display:none
                  const svg = btn.querySelector('svg, img');
                  const svgStyle = window.getComputedStyle(svg);
                  const parentSpan = svg.parentElement;
                  const spanStyle = parentSpan && parentSpan !== btn ? window.getComputedStyle(parentSpan) : null;
                  if (svgStyle.display === 'none' || (spanStyle && spanStyle.display === 'none')) {
                    issues.push({
                      rule: 'empty_button',
                      detail: 'Button icon hidden by display:none: ' + (btn.id ? '#' + btn.id : btn.className)
                    });
                  }
                }
              });

              // Emoji check across all visible text in active screen and header
              const emojiRegex = /[\\u{1F300}-\\u{1F9FF}|\\u{2600}-\\u{26FF}|\\u{2700}-\\u{27BF}]/u;
              const textEls = document.querySelectorAll('header, .screen-panel.active, #viewport-rooms-sidebar, #viewport-hierarchy-panel');
              textEls.forEach(container => {
                const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
                let node;
                while (node = walker.nextNode()) {
                  const val = node.nodeValue;
                  if (emojiRegex.test(val)) {
                    // Ignore comments or script contents
                    if (node.parentElement && !['SCRIPT', 'STYLE'].includes(node.parentElement.tagName)) {
                      issues.push({
                        rule: 'emoji_detected',
                        detail: 'Emoji found in text: "' + val.trim().slice(0, 30) + '" in ' + node.parentElement.tagName
                      });
                    }
                  }
                }
              });

              // (e) Panel overlaps & Button elementFromPoint interception
              const visibleButtons = Array.from(document.querySelectorAll('header button, .nav-rail button, .viewport-mode-bar button, .screen-panel.active button'))
                .filter(b => {
                  const st = window.getComputedStyle(b);
                  if (st.display === 'none' || st.visibility === 'hidden') return false;
                  const r = b.getBoundingClientRect();
                  return r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= W && r.top >= 0 && r.bottom <= H;
                });

              visibleButtons.slice(0, 15).forEach(btn => {
                const r = btn.getBoundingClientRect();
                const cx = Math.floor(r.left + r.width / 2);
                const cy = Math.floor(r.top + r.height / 2);
                const elAtPt = document.elementFromPoint(cx, cy);
                if (elAtPt && !btn.contains(elAtPt) && elAtPt !== btn) {
                  issues.push({
                    rule: 'button_intercepted',
                    detail: (btn.id ? '#' + btn.id : btn.className) + ' center is covered by ' + elAtPt.tagName + '.' + elAtPt.className
                  });
                }
              });

              // (f) Touch target size on touch viewports (>= 44x44)
              if (isTouch) {
                const touchControls = document.querySelectorAll('.header-actions button, .nav-rail button, .viewport-mode-bar button, #btn-mobile-create-fab, .mobile-bottom-bar button');
                touchControls.forEach(ctrl => {
                  const st = window.getComputedStyle(ctrl);
                  if (st.display === 'none' || st.visibility === 'hidden') return;
                  const r = ctrl.getBoundingClientRect();
                  if (r.width === 0 || r.height === 0) return;
                  if (r.width < 43.5 || r.height < 43.5) {
                    issues.push({
                      rule: 'touch_target_small',
                      detail: (ctrl.id ? '#' + ctrl.id : ctrl.className) + ' target ' + Math.round(r.width) + 'x' + Math.round(r.height) + 'px < 44x44px'
                    });
                  }
                });
              }

              return issues;
            })()
          `,
          returnByValue: true
        });

        if (auditRes && auditRes.result && auditRes.result.value) {
          const issues = auditRes.result.value;
          issues.forEach(iss => {
            recordViolation(iss.rule, scr.name, theme, vp, iss.detail);
          });
        }
      }
    }
  }

  // (g) Contrast WCAG AA checks
  console.log(`\n--- RUNNING WCAG AA COLOR CONTRAST AUDIT ---`);
  const contrastRes = await sendCDP('Runtime.evaluate', {
    expression: `
      (() => {
        function luminance(r, g, b) {
          const toL = c => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
          return 0.2126*toL(r) + 0.7152*toL(g) + 0.0722*toL(b);
        }
        function parseRgb(str) {
          const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/);
          if (m) return { r: parseInt(m[1]), g: parseInt(m[2]), b: parseInt(m[3]) };
          return { r: 255, g: 255, b: 255 };
        }
        function ratio(c1, c2) {
          const L1 = Math.max(luminance(c1.r, c1.g, c1.b), luminance(c2.r, c2.g, c2.b));
          const L2 = Math.min(luminance(c1.r, c1.g, c1.b), luminance(c2.r, c2.g, c2.b));
          return (L1 + 0.05) / (L2 + 0.05);
        }

        const contrastIssues = [];
        const testElements = document.querySelectorAll('.btn-header.primary, .btn-primary, .est-total-num, h1, .brand-title, .badge-dim');
        testElements.forEach(el => {
          const style = window.getComputedStyle(el);
          const fg = parseRgb(style.color);
          let bgStr = style.backgroundColor;
          if (bgStr === 'rgba(0, 0, 0, 0)' || bgStr === 'transparent') {
            bgStr = window.getComputedStyle(document.body).backgroundColor;
          }
          const bg = parseRgb(bgStr);
          const r = ratio(fg, bg);
          const fontSize = parseFloat(style.fontSize) || 14;
          const minRatio = (fontSize >= 18 || (fontSize >= 14 && style.fontWeight >= 700)) ? 3.0 : 4.5;
          if (r < minRatio) {
            contrastIssues.push({
              rule: 'wcag_contrast_fail',
              detail: (el.id || el.className) + ' contrast ratio ' + r.toFixed(2) + ':1 < required ' + minRatio + ':1'
            });
          }
        });
        return contrastIssues;
      })()
    `,
    returnByValue: true
  });

  if (contrastRes && contrastRes.result && contrastRes.result.value) {
    const issues = contrastRes.result.value;
    issues.forEach(iss => {
      recordViolation(iss.rule, 'WCAG Audit', 'current', { label: 'general' }, iss.detail);
    });
  }

  ws.close();
  cleanup();

  console.log('\n========================================');
  console.log('AUDIT SUMMARY:');
  console.log(`Total Violations Recorded: ${allViolations.length}`);

  const byCategory = {};
  allViolations.forEach(v => {
    byCategory[v.category] = (byCategory[v.category] || 0) + 1;
  });
  Object.entries(byCategory).forEach(([cat, count]) => {
    console.log(`  ${cat}: ${count} violation(s)`);
  });

  const reportOut = {
    timestamp: new Date().toISOString(),
    totalViolations: allViolations.length,
    byCategory,
    violations: allViolations
  };
  fs.writeFileSync(path.join(__dirname, 'ui_overflow_crawl_report.json'), JSON.stringify(reportOut, null, 2));
  console.log('\nReport written to tools/ui_overflow_crawl_report.json');

  if (allViolations.length > 0) {
    console.log('\n❌ TEST FAILED: Violations found (as expected BEFORE layout fixes).');
    process.exit(1);
  } else {
    console.log('\n✅ TEST PASSED: 0 violations found.');
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Crawler crashed:', err);
  process.exit(1);
});
