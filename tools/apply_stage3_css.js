/**
 * Stage 3: Modern UI redesign styles for cards, tables, inputs, empty states,
 * and unified screens per Stage 3 spec.
 */
const fs = require('fs');

const stage3Css = `
/* ==========================================================================
   STAGE 3: UNIFIED DESIGN SYSTEM — SCREENS, CARDS, INPUTS, TABLES, STATES
   ========================================================================== */

/* Universal Inputs & Selects */
input[type="text"],
input[type="number"],
input[type="search"],
select,
textarea {
  background: var(--surface) !important;
  color: var(--text) !important;
  border: 1px solid var(--border) !important;
  border-radius: var(--radius-sm, 8px) !important;
  padding: 8px 12px !important;
  font-family: var(--font-sans) !important;
  font-size: 13px !important;
  transition: border-color 0.15s ease, box-shadow 0.15s ease !important;
  outline: none !important;
}

input:focus,
select:focus,
textarea:focus {
  border-color: var(--accent) !important;
  box-shadow: 0 0 0 3px rgba(61, 214, 198, 0.15) !important;
}

body:not(.dark-theme) input:focus,
body:not(.dark-theme) select:focus,
body:not(.dark-theme) textarea:focus {
  box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.15) !important;
}

input:disabled,
select:disabled,
button:disabled {
  opacity: 0.5 !important;
  cursor: not-allowed !important;
}

/* Button Component Styles */
.btn-header,
.project-tab-btn,
.mode-pill-btn,
.catalog-filter-pill,
.subtab-btn {
  border-radius: var(--radius-sm, 8px) !important;
  transition: all 0.15s ease !important;
}

.btn-header:hover,
.project-tab-btn:hover {
  border-color: var(--accent) !important;
  color: var(--text) !important;
}

.btn-header.primary {
  background: var(--accent) !important;
  color: #0F172A !important;
  border: 1px solid var(--accent) !important;
  font-weight: 600 !important;
}

body:not(.dark-theme) .btn-header.primary {
  color: #FFFFFF !important;
}

.btn-header.primary:hover {
  filter: brightness(1.1);
  box-shadow: var(--shadow-sm);
}

/* Card Styling: unified radius-md (12px), soft border and shadow */
.project-card,
.material-card,
.sample-card,
.catalog-item-card,
.catalog-card {
  background: var(--surface) !important;
  border: 1px solid var(--border) !important;
  border-radius: var(--radius-md, 12px) !important;
  box-shadow: var(--shadow-sm) !important;
  transition: border-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease !important;
}

.project-card:hover,
.material-card:hover,
.sample-card:hover,
.catalog-item-card:hover,
.catalog-card:hover {
  border-color: var(--accent) !important;
  box-shadow: var(--shadow-md) !important;
}

.project-card.active-project {
  border-color: var(--accent) !important;
  background: var(--surface-2) !important;
  box-shadow: 0 0 0 1px var(--accent) !important;
}

.project-card-badge,
.sample-card-badge {
  background: var(--surface-2) !important;
  color: var(--accent) !important;
  border-radius: var(--radius-sm, 8px) !important;
  font-weight: 600 !important;
}

.sample-card-estimate {
  color: var(--accent) !important;
  font-family: var(--font-mono, monospace) !important;
  font-weight: 700 !important;
}

.sample-card-stats {
  background: var(--surface-2) !important;
  border-radius: var(--radius-sm, 8px) !important;
  border: 1px solid var(--border) !important;
}

/* Screen Panels & Containers */
.screen-panel {
  background: var(--bg) !important;
  color: var(--text) !important;
}

/* Tables in Estimate, Prices, Passport */
table.estimate-table,
table.price-table,
table.passport-table,
.screen-panel table {
  width: 100% !important;
  border-collapse: separate !important;
  border-spacing: 0 !important;
  border: 1px solid var(--border) !important;
  border-radius: var(--radius-md, 12px) !important;
  overflow: hidden !important;
  background: var(--surface) !important;
  box-shadow: var(--shadow-sm) !important;
}

table.estimate-table th,
table.price-table th,
.screen-panel table th {
  background: var(--surface-2) !important;
  color: var(--text) !important;
  font-weight: 600 !important;
  padding: 10px 14px !important;
  border-bottom: 1px solid var(--border) !important;
  text-align: left !important;
  font-size: 12.5px !important;
}

table.estimate-table td,
table.price-table td,
.screen-panel table td {
  padding: 10px 14px !important;
  border-bottom: 1px solid var(--border) !important;
  color: var(--text) !important;
  font-size: 13px !important;
  transition: background 0.12s ease !important;
}

table.estimate-table tr:last-child td,
table.price-table tr:last-child td,
.screen-panel table tr:last-child td {
  border-bottom: none !important;
}

table.estimate-table tr:hover td,
table.price-table tr:hover td,
.screen-panel table tr:hover td {
  background: var(--surface-2) !important;
}

/* Active tabs & pills */
.project-tab-btn.active,
.subtab-btn.active,
.catalog-filter-pill.active {
  background: var(--surface-2) !important;
  border-color: var(--accent) !important;
  color: var(--accent) !important;
  font-weight: 600 !important;
}

/* 3D Viewport Toolbars & Panels */
.viewport-mode-bar,
.viewport-gizmo-bar,
.tool-palette,
.rooms-panel,
.inspector-panel {
  background: var(--surface) !important;
  border: 1px solid var(--border) !important;
  border-radius: var(--radius-md, 12px) !important;
  box-shadow: var(--shadow-md) !important;
  color: var(--text) !important;
}

.rooms-panel-header,
.inspector-panel-header {
  border-bottom: 1px solid var(--border) !important;
  background: var(--surface-2) !important;
  border-radius: var(--radius-md, 12px) var(--radius-md, 12px) 0 0 !important;
}

/* Empty States */
.empty-state,
.inspector-empty-state,
.catalog-empty {
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  text-align: center !important;
  padding: 32px 20px !important;
  color: var(--text-muted) !important;
}

.empty-state svg,
.inspector-empty-state svg {
  margin-bottom: 12px !important;
  stroke: var(--text-muted) !important;
}
`;

let appCss = fs.readFileSync('app.css', 'utf8');

// If not yet appended, append it
if (!appCss.includes('STAGE 3: UNIFIED DESIGN SYSTEM')) {
  appCss += '\n' + stage3Css;
  fs.writeFileSync('app.css', appCss, 'utf8');
  console.log('app.css: added Stage 3 unified design system styles');
} else {
  console.log('app.css: Stage 3 styles already present');
}

// Regenerate app.min.css
let minCss = appCss
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s*([\{\};:,>~+])\s*/g, '$1')
  .replace(/\s+/g, ' ')
  .trim();

fs.writeFileSync('app.min.css', minCss, 'utf8');
console.log('app.min.css: successfully re-minified and written (length: ' + minCss.length + ' bytes)');
