/*
 * Functions run inside the page being printed (loaded by BindMD before printing). Plain JavaScript on purpose:
 * this file is injected as it is, never bundled. Everything is exposed as window.__bindmd.
 */
(function () {
  'use strict';

  var PX_PER_MM = 96 / 25.4;
  var text = function (el) { return el.textContent.replace(/\s+/g, ' ').trim(); };

  /** Waits for fonts and images, so that measurements are final. */
  function ready() {
    var imgs = Array.prototype.slice.call(document.images).filter(function (i) { return !i.complete; });
    return Promise.all([document.fonts.ready].concat(imgs.map(function (i) {
      return new Promise(function (r) { i.addEventListener('load', r); i.addEventListener('error', r); });
    }))).then(function () { return true; });
  }

  /**
   * Lists, code, tables, quotes and alerts taller than `limitPx` may split across pages; smaller ones stay whole.
   */
  function markBreakable(limitPx) {
    var n = 0;
    document.querySelectorAll(
      'section.doc :is(ul, ol, li, pre, table, blockquote, figure, div.note, div.tip, div.important, div.warning, div.caution)'
    ).forEach(function (el) {
      if (el.getBoundingClientRect().height > limitPx) { el.classList.add('breakable'); n++; }
    });
    return n;
  }

  /**
   * Returns the headings listed in the table of contents (up to `depth`), the sections for the running header,
   * and the table-of-contents title. Each top-level heading after the first one in the same file starts a new
   * page and a new section. Invisible markers (@@H<n>@@) are put at the start of each heading so that the page
   * of every heading can be found in the printed PDF.
   */
  function prepareHeadings(depth) {
    var sel = [];
    for (var i = 1; i <= depth; i++) sel.push('section.doc h' + i);
    var hs = Array.prototype.slice.call(document.querySelectorAll(sel.join(', '))).filter(function (h) { return h.id; });
    var index = new Map(hs.map(function (h, i) { return [h, i]; }));
    var entries = [];
    document.querySelectorAll('section.doc').forEach(function (sec) {
      var inside = hs.filter(function (h) { return sec.contains(h); });
      var tops = inside.filter(function (h) { return h.tagName === 'H1'; });
      tops.forEach(function (h, k) {
        if (k > 0) h.classList.add('new-page');
        entries.push({ idx: index.get(h), text: text(h) });
      });
      if (!tops.length && inside.length) entries.push({ idx: index.get(inside[0]), text: text(inside[0]) });
    });
    var texts = hs.map(text);   // read before the markers are added
    hs.forEach(function (h, i) {
      var s = document.createElement('span');
      s.className = 'hm';
      s.textContent = '@@H' + i + '@@';
      h.prepend(s);
    });
    return {
      ids: hs.map(function (h) { return h.id; }),
      levels: hs.map(function (h) { return Number(h.tagName.charAt(1)); }),
      texts: texts,
      entries: entries,
    };
  }

  /**
   * Fills the leader dots of each table-of-contents entry with a whole number of dots, evenly distributed:
   * the first starts right after the title and the last ends right before the page number.
   */
  function fillDots() {
    document.querySelectorAll('.toc .dots').forEach(function (d) {
      d.textContent = '';
      var fs = parseFloat(getComputedStyle(d).fontSize);
      var n = Math.max(1, Math.floor(d.clientWidth / (fs * 0.75)));
      d.innerHTML = '<i>.</i>'.repeat(n);
    });
    return true;
  }

  /** Removes the heading markers and writes the page numbers into the table of contents. */
  function setPageNumbers(ids, pages) {
    document.querySelectorAll('.hm').forEach(function (e) { e.remove(); });
    var byId = new Map();
    document.querySelectorAll('.toc .pn').forEach(function (e) { byId.set(e.dataset.id, e); });
    ids.forEach(function (id, i) {
      var el = byId.get(id);
      if (el) el.textContent = pages[i];
    });
    return true;
  }

  /** Boxes of the partially done tasks ("- [-]", marked by export.lua) shown as indeterminate. */
  function partialTasks() {
    Array.prototype.forEach.call(document.querySelectorAll('.task-partial'), function (s) {
      var box = s.previousElementSibling;
      if (box && box.type === 'checkbox') box.indeterminate = true;
    });
    return true;
  }

  /** On paper a closed <details> would hide its content: every one is printed open. */
  function openDetails() {
    Array.prototype.forEach.call(document.querySelectorAll('details'), function (d) { d.open = true; });
    return true;
  }

  /** Applies the GitHub code colors (code-colors.js must be loaded). */
  function codeColors() {
    if (window.githubCodeColors) window.githubCodeColors(document);
    return true;
  }

  // ---------------------------------------------------------------------------------------------------------
  // Overlay document: one SVG per page with header, logo, footer texts, footer image and page number.
  // d = { w, h, margin, headerLine, headerBaseline, footerBaseline, headerFont, footerFont (mm), color,
  //       ruleColor, logo: {url, w, h} | null, footerImage: {url, w, h, slot} | null, pages: [...] }
  // pages[i] = { left, right, line, logo, footer: { left, center, right } }
  function buildOverlay(d) {
    var NS = 'http://www.w3.org/2000/svg';
    var GAP = 4.2; // mm, minimum space between texts
    var root = document.getElementById('pages');
    var mk = function (name, attrs, parent) {
      var el = document.createElementNS(NS, name);
      for (var k in attrs) el.setAttribute(k, attrs[k]);
      if (parent) parent.appendChild(el);
      return el;
    };

    // Text measuring and truncation with an ellipsis
    var probeSvg = mk('svg', { width: '0', height: '0', style: 'position:absolute' }, document.body);
    var probe = mk('text', { 'font-size': '1' }, probeSvg);
    var widthOf = function (t, size) { probe.textContent = t; return probe.getComputedTextLength() * size; };
    var fit = function (t, max, size) {
      if (!t || max <= 0) return '';
      if (widthOf(t, size) <= max) return t;
      var chars = Array.from(t);
      while (chars.length > 1 && widthOf(chars.join('').trimEnd() + '…', size) > max) chars.pop();
      return chars.join('').trimEnd() + '…';
    };

    var availW = d.w - d.margin.left - d.margin.right;
    var x0 = d.margin.left, x1 = d.w - d.margin.right;
    var logoW = d.logo ? d.logo.w : 0;

    d.pages.forEach(function (p) {
      var page = document.createElement('div');
      page.className = 'pg';
      root.appendChild(page);
      var svg = mk('svg', { width: d.w + 'mm', height: d.h + 'mm', viewBox: '0 0 ' + d.w + ' ' + d.h }, page);

      // Header
      if (p.logo && d.logo) {
        mk('image', {
          href: d.logo.url, x: (d.w - d.logo.w) / 2, y: d.headerLine - 1.5 - d.logo.h,
          width: d.logo.w, height: d.logo.h, preserveAspectRatio: 'xMidYMid meet',
        }, svg);
      }
      var fsH = d.headerFont;
      var left = '', right = '';
      if (d.logo && p.logo) {
        var side = (availW - logoW) / 2 - GAP;
        left = fit(p.left, side, fsH);
        right = fit(p.right, side, fsH);
      } else {
        left = fit(p.left, p.right ? availW * 0.55 : availW, fsH);
        right = fit(p.right, availW - (left ? widthOf(left, fsH) : 0) - GAP, fsH);
      }
      var attrsH = { 'font-size': fsH, fill: d.color, y: d.headerBaseline };
      if (left) mk('text', Object.assign({ x: x0 }, attrsH), svg).textContent = left;
      if (right) mk('text', Object.assign({ x: x1, 'text-anchor': 'end' }, attrsH), svg).textContent = right;
      if (p.line && (left || right)) {
        mk('line', { x1: x0, x2: x1, y1: d.headerLine, y2: d.headerLine, stroke: d.ruleColor, 'stroke-width': 0.5 / 72 * 25.4 }, svg);
      }

      // Footer
      var fsF = d.footerFont;
      var slotX = { left: x0, center: d.w / 2, right: x1 };
      var anchor = { left: 'start', center: 'middle', right: 'end' };
      ['left', 'center', 'right'].forEach(function (slot) {
        if (d.footerImage && d.footerImage.slot === slot) {
          var fi = d.footerImage;
          var x = slot === 'left' ? x0 : slot === 'right' ? x1 - fi.w : (d.w - fi.w) / 2;
          mk('image', { href: fi.url, x: x, y: d.h - 4 - fi.h, width: fi.w, height: fi.h, preserveAspectRatio: 'xMidYMid meet' }, svg);
          return;
        }
        var t = fit(p.footer[slot], availW / 3 - GAP, fsF);
        if (t) {
          mk('text', { x: slotX[slot], y: d.h - d.footerBaseline, 'font-size': fsF, fill: d.color, 'text-anchor': anchor[slot] }, svg).textContent = t;
        }
      });
    });
    probeSvg.remove();
    return ready();
  }

  window.__bindmd = {
    ready: ready, markBreakable: markBreakable, prepareHeadings: prepareHeadings, fillDots: fillDots,
    setPageNumbers: setPageNumbers, codeColors: codeColors, partialTasks: partialTasks, openDetails: openDetails, buildOverlay: buildOverlay, PX_PER_MM: PX_PER_MM,
  };
})();
