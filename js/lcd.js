/*
 * lcd.js - seven-segment LCD-style timer display drawn as SVG.
 */
(function (root) {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var VIEW_W = 512;
  var VIEW_H = 100;
  var GAP = 8;
  var DIGIT_W = 56;
  var NARROW_W = 16;

  // segment rectangles inside a 56x100 digit cell
  var SEGMENTS = {
    a: [6, 0, 44, 10],
    b: [46, 6, 10, 39],
    c: [46, 55, 10, 39],
    d: [6, 90, 44, 10],
    e: [0, 55, 10, 39],
    f: [0, 6, 10, 39],
    g: [6, 45, 44, 10]
  };

  var DIGIT_SEGMENTS = {
    '0': 'abcdef',
    '1': 'bc',
    '2': 'abged',
    '3': 'abgcd',
    '4': 'fgbc',
    '5': 'afgcd',
    '6': 'afgedc',
    '7': 'abc',
    '8': 'abcdefg',
    '9': 'abcdfg'
  };

  function rectEl(x, y, w, h, rx) {
    var rect = document.createElementNS(NS, 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', rx);
    rect.setAttribute('fill', '#000');
    return rect;
  }

  function Lcd(container) {
    this.container = container;
    this.svg = document.createElementNS(NS, 'svg');
    this.svg.setAttribute('viewBox', '0 0 ' + VIEW_W + ' ' + VIEW_H);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.svg.setAttribute('aria-hidden', 'true');
    container.appendChild(this.svg);
    this.layoutKey = null;
    this.groups = [];
  }

  Lcd.prototype._width = function (ch) {
    return /\d/.test(ch) ? DIGIT_W : ch === ' ' ? 20 : NARROW_W;
  };

  Lcd.prototype._rebuild = function (text) {
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    this.groups = [];

    var widths = [];
    var total = 0;
    var i;
    for (i = 0; i < text.length; i++) {
      widths.push(this._width(text[i]));
      total += widths[i];
      if (i < text.length - 1) total += GAP;
    }

    // Fit the viewBox to the actual text so short times render as large as
    // possible; the CSS aspect ratio keeps the layout from jumping.
    this.svg.setAttribute('viewBox', '0 0 ' + (total || VIEW_W) + ' ' + VIEW_H);
    var x = 0;
    for (i = 0; i < text.length; i++) {
      var ch = text[i];
      var group = document.createElementNS(NS, 'g');
      group.setAttribute('transform', 'translate(' + x + ',0)');
      var entry;

      if (/\d/.test(ch)) {
        var segs = {};
        Object.keys(SEGMENTS).forEach(function (name) {
          var r = SEGMENTS[name];
          var rect = rectEl(r[0], r[1], r[2], r[3], 5);
          rect.setAttribute('opacity', '0');
          group.appendChild(rect);
          segs[name] = rect;
        });
        entry = { type: 'digit', segs: segs };
      } else if (ch === '.' || ch === ':') {
        var dots = [];
        var d1 = rectEl(3, ch === '.' ? 86 : 28, 10, 10, 2);
        dots.push(d1);
        group.appendChild(d1);
        if (ch === ':') {
          var d2 = rectEl(3, 62, 10, 10, 2);
          dots.push(d2);
          group.appendChild(d2);
        }
        entry = { type: 'dots', dots: dots };
      } else {
        entry = { type: 'blank' };
      }

      this.groups.push(entry);
      this.svg.appendChild(group);
      x += widths[i] + GAP;
    }

    this.layoutKey = text.replace(/\d/g, 'd');
  };

  Lcd.prototype.set = function (text) {
    text = text || '';
    var key = text.replace(/\d/g, 'd');
    if (key !== this.layoutKey) this._rebuild(text);

    for (var i = 0; i < text.length && i < this.groups.length; i++) {
      var group = this.groups[i];
      if (group.type !== 'digit') continue;
      var on = DIGIT_SEGMENTS[text[i]] || '';
      Object.keys(group.segs).forEach(function (name) {
        group.segs[name].setAttribute('opacity', on.indexOf(name) !== -1 ? '1' : '0');
      });
    }
  };

  root.Lcd = Lcd;
})(typeof window !== 'undefined' ? window : globalThis);
