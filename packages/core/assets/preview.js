/*
 * Live preview page. Talks to the host (the app window) with postMessage.
 * Host → page:
 *   { type: 'options', dark, mono, pageWidth, zoom }   theme, code without colors, width of the PDF text area (px),
 *                                                  zoom (0 = fit to the width, between MIN_FIT and MAX_FIT)
 *   { type: 'render', html, scrollTop? }           new HTML of the file
 *   { type: 'scrollTo', top }                      scroll position (synchronized scrolling)
 *   { type: 'reveal', frag }                       scrolls to the heading with this anchor
 * Page → host:
 *   { type: 'ready' }
 *   { type: 'layout', headings: [{ text, top }], height }   after every render, resize or image load
 *   { type: 'scroll', top }                        scrolled by the user
 *   { type: 'open', file, frag }                   link to another file of the project
 *   { type: 'external', url }                      web or mail link
 *   { type: 'zoom', value }                        zoom in use (after fitting)
 *   { type: 'zoomStep', dir }                      Ctrl + wheel or Ctrl + +/-/0 on the page: 1 bigger, -1 smaller,
 *                                                  0 back to fitting
 *   { type: 'task', index, checked }               task box clicked: index among the task boxes, new state
 */
(function () {
  'use strict';
  var doc, main;
  var pageWidth = 0;
  var zoom = 0;                 // 0 = fit to the width
  var MIN_FIT = 0.5;            // fitting never shrinks below this: the page scrolls sideways instead
  var MAX_FIT = 1.25;           // nor grows above this, when there is room
  var programmatic = 0;   // time of the last scroll made by the host: its scroll events are not reported
  var pendingReveal = '';

  function post(m) { window.parent.postMessage(m, '*'); }
  // task boxes, in bullet lists (.task-list) and in numbered lists (no class: found by their place, as in github-pdf.css)
  var TASK_BOX = 'li > label:first-child > input[type=checkbox]:first-child, li > p:first-child > label:first-child > input[type=checkbox]:first-child';

  var lastZoom = 0;
  function fit() {
    if (!pageWidth) return;
    var z = zoom;
    // fitted to the room, rounded down to whole percents (no blurry fractions, a stable number in the zoom bar)
    if (!z) z = Math.floor(100 * Math.max(MIN_FIT, Math.min(MAX_FIT, document.documentElement.clientWidth / (pageWidth + 64)))) / 100;
    main.style.zoom = z === 1 ? '' : String(z);
    if (z !== lastZoom) { lastZoom = z; post({ type: 'zoom', value: z }); }
  }

  var layoutTimer = 0;
  function layout() {
    clearTimeout(layoutTimer);
    layoutTimer = setTimeout(function () {
      var hs = Array.prototype.map.call(doc.querySelectorAll('h1, h2, h3, h4, h5, h6'), function (h) {
        return { text: h.textContent, top: h.getBoundingClientRect().top + window.scrollY };
      });
      post({ type: 'layout', headings: hs, height: document.documentElement.scrollHeight });
    }, 30);
  }

  function scrollToTop(top) {
    programmatic = Date.now();
    window.scrollTo(0, top);
  }

  function reveal(frag) {
    if (!frag) return;
    var all = doc.querySelectorAll('[id]');
    for (var i = 0; i < all.length; i++) {
      var id = all[i].id;
      if (id === frag || id.slice(-(frag.length + 2)) === '--' + frag) {
        all[i].scrollIntoView({ block: 'start' });
        all[i].classList.add('bindmd-target');
        (function (el) { setTimeout(function () { el.classList.remove('bindmd-target'); }, 1300); })(all[i]);
        return true;
      }
    }
    return false;
  }

  window.addEventListener('message', function (e) {
    var m = e.data || {};
    if (m.type === 'options') {
      document.documentElement.classList.toggle('dark', !!m.dark);
      document.body.classList.toggle('mono-code', !!m.mono);
      pageWidth = m.pageWidth || 0;
      zoom = m.zoom || 0;
      if (pageWidth) document.documentElement.style.setProperty('--page-width', pageWidth + 'px');
      fit();
      layout();
    } else if (m.type === 'render') {
      var keep = typeof m.scrollTop === 'number' ? m.scrollTop : window.scrollY;
      doc.innerHTML = m.html;
      if (window.githubCodeColors) window.githubCodeColors(document);
      // partially done tasks ("- [-]", marked by export.lua): indeterminate boxes
      Array.prototype.forEach.call(doc.querySelectorAll('.task-partial'), function (s) {
        var box = s.previousElementSibling;
        if (box && box.type === 'checkbox') box.indeterminate = true;
      });
      Array.prototype.forEach.call(doc.querySelectorAll('img'), function (img) {
        if (!img.complete) img.addEventListener('load', layout, { once: true });
      });
      scrollToTop(keep);
      if (pendingReveal && reveal(pendingReveal)) pendingReveal = '';
      layout();
    } else if (m.type === 'scrollTo') {
      scrollToTop(m.top);
    } else if (m.type === 'reveal') {
      if (!reveal(m.frag)) pendingReveal = m.frag;
    }
  });

  document.addEventListener('DOMContentLoaded', function () {
    doc = document.getElementById('doc');
    main = document.querySelector('main');
    window.addEventListener('resize', function () { fit(); layout(); });
    // Ctrl + wheel, Ctrl + +/-/0 on the preview: zoom steps, chosen by the host (it keeps the zoom)
    // (a touchpad sends many small deltas: one step for each notch's worth)
    var wheelSum = 0;
    window.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      wheelSum += e.deltaY;
      if (Math.abs(wheelSum) < 50) return;
      post({ type: 'zoomStep', dir: wheelSum < 0 ? 1 : -1 });
      wheelSum = 0;
    }, { passive: false });
    document.addEventListener('keydown', function (e) {
      if (!e.ctrlKey || e.altKey) return;
      var dir = e.key === '+' || e.key === '=' || e.code === 'NumpadAdd' ? 1
        : e.key === '-' || e.code === 'NumpadSubtract' ? -1 : e.key === '0' || e.code === 'Numpad0' ? 0 : null;
      if (dir === null) return;
      e.preventDefault();
      post({ type: 'zoomStep', dir: dir });
    });
    window.addEventListener('scroll', function () {
      if (Date.now() - programmatic < 150) return;
      post({ type: 'scroll', top: window.scrollY });
    }, { passive: true });
    document.addEventListener('click', function (e) {
      var box = e.target.closest && e.target.closest('input[type=checkbox]');
      if (box && !box.matches(TASK_BOX)) box = null;
      if (box) {
        // the text is changed by the editor, then rendered again
        e.preventDefault();
        var all = Array.prototype.slice.call(doc.querySelectorAll(TASK_BOX));
        // during the click the box already shows its new state (preventDefault puts the old one back afterwards)
        post({ type: 'task', index: all.indexOf(box), checked: box.checked });
        return;
      }
      var a = e.target.closest && e.target.closest('a');
      if (!a) return;
      var file = a.getAttribute('data-file');
      var href = a.getAttribute('href') || '';
      if (file) {
        e.preventDefault();
        post({ type: 'open', file: file, frag: a.getAttribute('data-frag') || '' });
      } else if (/^(https?:|mailto:)/i.test(href)) {
        e.preventDefault();
        post({ type: 'external', url: href });
      } else if (href.charAt(0) === '#') {
        e.preventDefault();
        var target = document.getElementById(decodeURIComponent(href.slice(1)));
        if (target) target.scrollIntoView({ block: 'start' });
      } else {
        e.preventDefault();
      }
    });
    post({ type: 'ready' });
  });
})();
