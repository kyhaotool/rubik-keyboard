/*
 * renderer.js - canvas renderer + drag interaction for the 3x3 virtual cube.
 */
(function (root) {
  'use strict';

  var Cube = root.Cube;
  var FACE_COLORS = Cube.COLORS;
  var UNITS = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  var QUARTER = Math.PI / 2;
  var LIGHT = normalize3([-0.35, 0.62, 0.7]);

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function scale(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function cross(a, b) {
    return [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ];
  }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function normalize3(v) {
    var len = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / len, v[1] / len, v[2] / len];
  }

  function normalize2(x, y) {
    var len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  }

  function rotateGeneral(v, axis, angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    var x = v[0], y = v[1], z = v[2];
    if (axis === 0) return [x, y * c - z * s, y * s + z * c];
    if (axis === 1) return [x * c + z * s, y, -x * s + z * c];
    return [x * c - y * s, x * s + y * c, z];
  }

  function shade(hex, k) {
    var r = Math.round(parseInt(hex.slice(1, 3), 16) * k);
    var g = Math.round(parseInt(hex.slice(3, 5), 16) * k);
    var b = Math.round(parseInt(hex.slice(5, 7), 16) * k);
    return 'rgb(' + clamp(r, 0, 255) + ',' + clamp(g, 0, 255) + ',' + clamp(b, 0, 255) + ')';
  }

  function pointInPoly(pt, poly) {
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i].x, yi = poly[i].y;
      var xj = poly[j].x, yj = poly[j].y;
      var intersects = ((yi > pt.y) !== (yj > pt.y)) &&
        (pt.x < ((xj - xi) * (pt.y - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersects) inside = !inside;
    }
    return inside;
  }

  function drawQuad(ctx, pts, fill, roundPx) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (roundPx > 0.5) {
      ctx.strokeStyle = fill;
      ctx.lineWidth = roundPx;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  class Renderer {
    constructor(canvas, cube, options) {
      options = options || {};
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.cube = cube;
      this.onTurn = options.onTurn || null;
      this.onMoveStart = options.onMoveStart || null;
      this.palette = options.palette || FACE_COLORS;
      this.bodyColor = options.bodyColor || '#0f1116';

      this.yaw = -35 * Math.PI / 180;
      this.pitch = 30 * Math.PI / 180;
      this.zoom = 1;

      this.width = 0;
      this.height = 0;
      this.faces = [];
      this.particles = [];
      this.drag = null;
      this.animation = null;
      this.queue = [];
      this.raf = null;

      this._onPointerDown = this.onPointerDown.bind(this);
      this._onPointerMove = this.onPointerMove.bind(this);
      this._onPointerUp = this.onPointerUp.bind(this);
      this._onWheel = this.onWheel.bind(this);
      this._onResize = this.resize.bind(this);
      this._onBlur = this.onBlur.bind(this);

      canvas.addEventListener('pointerdown', this._onPointerDown);
      canvas.addEventListener('wheel', this._onWheel, { passive: false });
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      window.addEventListener('pointermove', this._onPointerMove);
      window.addEventListener('pointerup', this._onPointerUp);
      window.addEventListener('pointercancel', this._onPointerUp);
      window.addEventListener('resize', this._onResize);
      window.addEventListener('blur', this._onBlur);

      if (typeof ResizeObserver !== 'undefined') {
        this._observer = new ResizeObserver(this._onResize);
        this._observer.observe(canvas);
      }

      this.resize();
    }

    resize() {
      var rect = this.canvas.getBoundingClientRect();
      var dpr = window.devicePixelRatio || 1;
      this.width = Math.max(1, Math.round(rect.width));
      this.height = Math.max(1, Math.round(rect.height));
      this.canvas.width = Math.round(this.width * dpr);
      this.canvas.height = Math.round(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.requestRender();
    }

    project(p) {
      var cy = Math.cos(this.yaw);
      var sy = Math.sin(this.yaw);
      var x = p[0] * cy + p[2] * sy;
      var z = -p[0] * sy + p[2] * cy;

      var cp = Math.cos(this.pitch);
      var sp = Math.sin(this.pitch);
      var y = p[1] * cp - z * sp;
      z = p[1] * sp + z * cp;

      var distance = 6.5;
      var base = Math.min(this.width, this.height) * 1.18 * this.zoom;
      var s = base / (distance - z);
      return {
        x: this.width / 2 + x * s,
        y: this.height / 2 - y * s,
        z: z,
        scale: s
      };
    }

    viewNormal(n) {
      var cy = Math.cos(this.yaw);
      var sy = Math.sin(this.yaw);
      var x = n[0] * cy + n[2] * sy;
      var z = -n[0] * sy + n[2] * cy;
      var cp = Math.cos(this.pitch);
      var sp = Math.sin(this.pitch);
      var y = n[1] * cp - z * sp;
      z = n[1] * sp + z * cp;
      return [x, y, z];
    }

    requestRender() {
      if (this.raf !== null) return;
      var self = this;
      this.raf = requestAnimationFrame(function (now) { self.render(now); });
    }

    render(now) {
      this.raf = null;
      var rotation = this.currentRotation(now === undefined ? performance.now() : now);
      this.drawScene(rotation);
      this.drawParticles();
      if (this.animation || this.queue.length || this.particles.length) this.requestRender();
    }

    currentRotation(now) {
      if (this.drag && this.drag.mode === 'turn' && this.drag.axis !== null) {
        return { axis: this.drag.axis, layer: this.drag.layer, angle: this.drag.angle };
      }
      if (!this.animation) return null;

      var a = this.animation;
      var t = clamp((now - a.start) / a.duration, 0, 1);
      if (t >= 1) {
        this.animation = null;
        var sign = Math.round(a.to / QUARTER);
        if (sign !== 0) {
          Cube.turn(this.cube, a.axis, a.layer, sign);
          if (this.onTurn) this.onTurn({ axis: a.axis, layer: a.layer, sign: sign });
        }
        if (this.queue.length) {
          var next = this.queue.shift();
          this._startAnimation(next, now);
          return { axis: next.axis, layer: next.layer, angle: 0 };
        }
        return null;
      }
      var eased = 1 - Math.pow(1 - t, 3);
      return { axis: a.axis, layer: a.layer, angle: a.from + (a.to - a.from) * eased };
    }

    _startAnimation(move, now) {
      this.animation = {
        axis: move.axis,
        layer: move.layer,
        from: 0,
        to: move.sign * QUARTER,
        start: now === undefined ? performance.now() : now,
        duration: 140
      };
      if (this.onMoveStart) {
        this.onMoveStart({ axis: move.axis, layer: move.layer, sign: move.sign });
      }
      this.requestRender();
    }

    drawScene(rotation) {
      var ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      var entries = [];
      var cubies = this.cube.cubies;

      for (var ci = 0; ci < cubies.length; ci++) {
        var cubie = cubies[ci];
        var inLayer = rotation && cubie.pos[rotation.axis] === rotation.layer;
        var rot = inLayer
          ? function (v) { return rotateGeneral(v, rotation.axis, rotation.angle); }
          : function (v) { return v; };
        var dpos = rot(cubie.pos);

        for (var axis = 0; axis < 3; axis++) {
          for (var side = -1; side <= 1; side += 2) {
            if (cubie.pos[axis] !== side) continue;

            var n0 = [0, 0, 0];
            n0[axis] = side;
            var u0 = UNITS[(axis + 1) % 3];
            var v0 = UNITS[(axis + 2) % 3];

            var n = rot(n0);
            var u = rot(u0);
            var v = rot(v0);
            var viewN = this.viewNormal(n);
            if (viewN[2] <= 0.0001) continue; // back-face culling
            var center = add(dpos, scale(n, 0.5));

            var bodyHalf = 0.487;
            var bodyPts = [
              add(add(center, scale(u, bodyHalf)), scale(v, bodyHalf)),
              add(add(center, scale(u, -bodyHalf)), scale(v, bodyHalf)),
              add(add(center, scale(u, -bodyHalf)), scale(v, -bodyHalf)),
              add(add(center, scale(u, bodyHalf)), scale(v, -bodyHalf))
            ].map(this.project.bind(this));

            var sticker = null;
            for (var si = 0; si < cubie.stickers.length; si++) {
              var candidate = cubie.stickers[si];
              if (candidate.normal[0] === n0[0] && candidate.normal[1] === n0[1] && candidate.normal[2] === n0[2]) {
                sticker = candidate;
                break;
              }
            }

            var stickerPts = null;
            if (sticker) {
              var h = 0.402;
              stickerPts = [
                add(add(center, scale(u, h)), scale(v, h)),
                add(add(center, scale(u, -h)), scale(v, h)),
                add(add(center, scale(u, -h)), scale(v, -h)),
                add(add(center, scale(u, h)), scale(v, -h))
              ].map(this.project.bind(this));
            }

            var z = 0;
            for (var pi = 0; pi < bodyPts.length; pi++) z += bodyPts[pi].z;
            z /= bodyPts.length;

            entries.push({
              bodyPts: bodyPts,
              stickerPts: stickerPts,
              z: z,
              ci: ci,
              n0: n0,
              normal: n,
              colorKey: sticker ? sticker.color : null,
              brightness: 0.68 + 0.32 * clamp(dot(viewN, LIGHT), 0, 1)
            });
          }
        }
      }

      entries.sort(function (a, b) { return a.z - b.z; });
      this.faces = entries;

      for (var ei = 0; ei < entries.length; ei++) {
        var entry = entries[ei];
        drawQuad(ctx, entry.bodyPts, this.bodyColor, 0);
        if (entry.stickerPts) {
          var edge = Math.hypot(
            entry.stickerPts[0].x - entry.stickerPts[1].x,
            entry.stickerPts[0].y - entry.stickerPts[1].y
          );
          drawQuad(ctx, entry.stickerPts, shade(this.palette[entry.colorKey] || '#888888', entry.brightness), Math.max(2, edge * 0.16));
        }
      }
    }

    burst() {
      var colors = ['#ff4d6d', '#ffd166', '#06d6a0', '#118ab2', '#ffffff', '#ff9f1c'];
      var cx = this.width / 2;
      var cy = this.height / 2;
      var room = 400 - this.particles.length;
      if (room <= 0) return;
      for (var i = 0; i < Math.min(64, room); i++) {
        var angle = Math.random() * Math.PI * 2;
        var speed = 2 + Math.random() * 6;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          size: 3 + Math.floor(Math.random() * 4),
          color: colors[Math.floor(Math.random() * colors.length)],
          life: 55 + Math.random() * 45,
          age: 0
        });
      }
      this.requestRender();
    }

    drawParticles() {
      if (!this.particles.length) return;
      var ctx = this.ctx;
      for (var i = this.particles.length - 1; i >= 0; i--) {
        var p = this.particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.22;
        p.vx *= 0.99;
        p.age++;
        if (p.age >= p.life) {
          this.particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;
    }

    pick(pt) {
      for (var i = this.faces.length - 1; i >= 0; i--) {
        var face = this.faces[i];
        if (!face.stickerPts) continue;
        if (pointInPoly(pt, face.stickerPts)) {
          return {
            cubieIndex: face.ci,
            cubie: this.cube.cubies[face.ci],
            normal: face.n0.slice(),
            entry: face
          };
        }
      }
      return null;
    }

    getPos(e) {
      var rect = this.canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    onPointerDown(e) {
      if (e.isTrusted === false) return;
      if (this.drag) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      var pt = this.getPos(e);
      var busy = !!this.animation || this.queue.length > 0;
      var hit = busy ? null : this.pick(pt);

      if (hit) {
        this.drag = {
          mode: 'turn',
          hit: hit,
          start: pt,
          axis: null,
          layer: 0,
          angle: 0,
          tangentScreen: null,
          signFactor: 1,
          unitPx: 1
        };
      } else {
        this.drag = {
          mode: 'orbit',
          start: pt,
          yaw0: this.yaw,
          pitch0: this.pitch
        };
      }
      e.preventDefault();
    }

    onPointerMove(e) {
      var d = this.drag;
      if (!d) return;
      var pt = this.getPos(e);

      if (d.mode === 'orbit') {
        this.yaw = d.yaw0 + (pt.x - d.start.x) * 0.0085;
        this.pitch = clamp(d.pitch0 + (pt.y - d.start.y) * 0.0085, -1.35, 1.35);
        this.requestRender();
        return;
      }

      var dx = pt.x - d.start.x;
      var dy = pt.y - d.start.y;

      if (d.axis === null) {
        if (Math.hypot(dx, dy) < 7) return;

        var normal = d.hit.normal;
        var axisIndex = normal[0] !== 0 ? 0 : normal[1] !== 0 ? 1 : 2;
        var t1 = UNITS[(axisIndex + 1) % 3];
        var t2 = UNITS[(axisIndex + 2) % 3];
        var faceCenter = add(d.hit.cubie.pos, scale(normal, 0.5));
        var c0 = this.project(faceCenter);
        var p1 = this.project(add(faceCenter, scale(t1, 0.5)));
        var p2 = this.project(add(faceCenter, scale(t2, 0.5)));
        var s1 = normalize2(p1.x - c0.x, p1.y - c0.y);
        var s2 = normalize2(p2.x - c0.x, p2.y - c0.y);
        var dot1 = dx * s1.x + dy * s1.y;
        var dot2 = dx * s2.x + dy * s2.y;
        var useFirst = Math.abs(dot1) >= Math.abs(dot2);
        var tangent = useFirst ? t1 : t2;
        var tangentScreen = useFirst ? s1 : s2;
        var axisVec = cross(normal, tangent);
        var turnAxis = axisVec[0] !== 0 ? 0 : axisVec[1] !== 0 ? 1 : 2;

        d.axis = turnAxis;
        d.layer = d.hit.cubie.pos[turnAxis];
        d.tangentScreen = tangentScreen;
        d.signFactor = axisVec[turnAxis];

        var sp = d.hit.entry.stickerPts;
        d.unitPx = Math.max(8, (
          Math.hypot(sp[0].x - sp[1].x, sp[0].y - sp[1].y) +
          Math.hypot(sp[1].x - sp[2].x, sp[1].y - sp[2].y)
        ) / 2);
      }

      var along = dx * d.tangentScreen.x + dy * d.tangentScreen.y;
      var raw = clamp((along / d.unitPx) * QUARTER, -Math.PI * 0.62, Math.PI * 0.62);
      d.angle = d.signFactor * raw;
      this.requestRender();
    }

    onPointerUp() {
      var d = this.drag;
      this.drag = null;
      if (!d) return;

      if (d.mode === 'turn' && d.axis !== null) {
        var target = Math.round(d.angle / QUARTER) * QUARTER;
        if (Math.abs(d.angle) < QUARTER * 0.32) target = 0;
        var sign = Math.round(target / QUARTER);

        this.animation = {
          axis: d.axis,
          layer: d.layer,
          from: d.angle,
          to: target,
          start: performance.now(),
          duration: 140
        };
        if (sign !== 0 && this.onMoveStart) {
          this.onMoveStart({ axis: d.axis, layer: d.layer, sign: sign });
        }
      }
      this.requestRender();
    }

    onBlur() {
      if (this.drag) {
        this.drag = null;
        this.requestRender();
      }
    }

    onWheel(e) {
      e.preventDefault();
      this.zoom = clamp(this.zoom * Math.exp(-e.deltaY * 0.0012), 0.6, 1.8);
      this.requestRender();
    }

    animateTurn(axis, layer, sign) {
      if (this.drag && this.drag.mode === 'turn') return false;
      var move = { axis: axis, layer: layer, sign: sign };
      if (this.animation) {
        if (this.queue.length >= 64) return false;
        this.queue.push(move);
        return true;
      }
      this._startAnimation(move);
      return true;
    }

    isBusy() {
      return !!this.animation || this.queue.length > 0 || !!(this.drag && this.drag.mode === 'turn');
    }

    cancel() {
      this.animation = null;
      this.queue.length = 0;
      if (this.drag && this.drag.mode === 'turn') this.drag = null;
      this.requestRender();
    }

    setPalette(palette) {
      if (!palette) return;
      this.palette = palette.colors || FACE_COLORS;
      this.bodyColor = palette.body || '#0f1116';
      this.requestRender();
    }

    resetView() {
      this.yaw = -35 * Math.PI / 180;
      this.pitch = 30 * Math.PI / 180;
      this.zoom = 1;
      this.requestRender();
    }
  }

  root.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
