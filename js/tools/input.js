/**
 * Nexora Measurement & Numeric Input Engine (SketchUp-Style VCB / Measurement Box)
 * Parses metric inputs in millimeters and meters.
 * Dual dimensions: "3500; 4000", "10x8", "10, 8", "3.5, 4.0" -> { width, length }
 * Single dimensions: "3500" -> 3.5m, "2.8" -> 2.8m, "3000" -> 3.0m
 */
(function(window) {
  'use strict';

  class NexoraInputEngine {
    constructor() {
      this.buffer = '';
      this.active = false;
      this.onInputChange = null;
      this.onCommit = null;
      this.onCancel = null;
    }

    /**
     * Parses a dimension string into metric meters
     * @param {string|number} input
     * @returns {number|Object|null} number in meters or { width: number, length: number }
     */
    static parseDimension(input) {
      if (typeof input === 'number') return input;
      if (!input || typeof input !== 'string') return null;

      const trimmed = input.trim();
      if (!trimmed) return null;

      // Dual dimension (width x length separated by comma, semicolon or x/×)
      if (/[;,x×*]/.test(trimmed)) {
        const parts = trimmed.split(/[;,x×*]/).map(p => p.trim()).filter(Boolean);
        if (parts.length >= 2) {
          const w = NexoraInputEngine.parseSingleValue(parts[0]);
          const l = NexoraInputEngine.parseSingleValue(parts[1]);
          if (w !== null && l !== null && w > 0 && l > 0) {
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
      if (isNaN(num) || num <= 0) return null;

      // If user typed without decimals and value >= 50, it is millimeters (e.g. 500, 3500, 10000)
      if (!clean.includes('.') && num >= 50) {
        return Math.round((num / 1000) * 1000) / 1000;
      }
      return Math.round(num * 1000) / 1000;
    }

    /**
     * Formats dimension into human-readable string (mm and meters)
     */
    static formatDimension(meters, showMm = true) {
      if (typeof meters !== 'number' || isNaN(meters)) return '0 мм';
      if (showMm) {
        return Math.round(meters * 1000) + ' мм';
      }
      return meters.toFixed(2) + ' м';
    }

    /**
     * Formats dual dimensions into e.g. "10000 × 8000 мм (80.0 м²)"
     */
    static formatDual(wMeters, lMeters) {
      const wMm = Math.round(wMeters * 1000);
      const lMm = Math.round(lMeters * 1000);
      const area = (wMeters * lMeters).toFixed(1);
      return `${wMm} × ${lMm} мм (${area} м²)`;
    }

    // Key handling for inline typing
    handleKeyDown(event) {
      if (!this.active) return false;

      const key = event.key;

      if (key === 'Enter') {
        event.preventDefault();
        const parsed = NexoraInputEngine.parseDimension(this.buffer);
        const committedBuffer = this.buffer;
        this.buffer = '';
        if (this.onCommit) this.onCommit(parsed, committedBuffer);
        return true;
      }

      if (key === 'Escape') {
        event.preventDefault();
        this.buffer = '';
        if (this.onCancel) this.onCancel();
        return true;
      }

      if (key === 'Backspace') {
        event.preventDefault();
        this.buffer = this.buffer.slice(0, -1);
        if (this.onInputChange) this.onInputChange(this.buffer);
        return true;
      }

      // Allowed characters for dimension input: digits, dot, comma, semicolon, x, space, minus
      if (/^[0-9.,;x×*\s-]$/i.test(key)) {
        event.preventDefault();
        this.buffer += key;
        if (this.onInputChange) this.onInputChange(this.buffer);
        return true;
      }

      return false;
    }

    clear() {
      this.buffer = '';
      if (this.onInputChange) this.onInputChange(this.buffer);
    }
  }

  window.NexoraInputEngine = NexoraInputEngine;
})(typeof window !== 'undefined' ? window : global);
