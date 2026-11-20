/**
 * Nexora Measurement & Numeric Input (Stage 8)
 * Parses SketchUp-style numeric inputs (e.g. "3500", "3.5", "3500; 4000", "3.5, 4.0")
 * Supports metric millimeters (default for integer >= 100) or meters (decimals or < 100).
 */
(function(window) {
  'use strict';

  class NexoraInputEngine {
    constructor() {
      this.buffer = '';
    }

    /**
     * Parses a dimension string into metric meters
     * e.g.:
     *   "3500" -> 3.5
     *   "3.5" -> 3.5
     *   "3500; 4000" -> { width: 3.5, length: 4.0 }
     *   "3.5, 4" -> { width: 3.5, length: 4.0 }
     */
    static parseDimension(input) {
      if (typeof input === 'number') return input;
      if (!input || typeof input !== 'string') return null;

      const trimmed = input.trim();
      // Dual dimension (width x length separated by comma, semicolon or x)
      if (/[;,x×]/.test(trimmed)) {
        const parts = trimmed.split(/[;,x×]/).map(p => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          const w = NexoraInputEngine.parseSingleValue(parts[0]);
          const l = NexoraInputEngine.parseSingleValue(parts[1]);
          if (w !== null && l !== null) {
            return { width: w, length: l };
          }
        }
      }

      return NexoraInputEngine.parseSingleValue(trimmed);
    }

    static parseSingleValue(valStr) {
      if (!valStr) return null;
      const clean = valStr.replace(/[^\d.-]/g, '');
      const num = parseFloat(clean);
      if (isNaN(num)) return null;

      // If user typed 500 or 3500 without decimals, it's millimeters -> convert to meters
      if (!clean.includes('.') && num >= 50) {
        return num / 1000;
      }
      return num;
    }

    /**
     * Format meters into human-readable SketchUp display string (mm or m)
     */
    static formatDimension(meters, showMm = true) {
      if (typeof meters !== 'number' || isNaN(meters)) return '0 мм';
      if (showMm) {
        return Math.round(meters * 1000) + ' мм';
      }
      return meters.toFixed(2) + ' м';
    }
  }

  window.NexoraInputEngine = NexoraInputEngine;
})(typeof window !== 'undefined' ? window : global);
