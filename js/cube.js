/*
 * cube.js - 3x3x3 cube model.
 *
 * Coordinates: x = right, y = up, z = front.
 * A "sign" is a right-hand-rule rotation about the positive axis:
 *   +1 => +90 degrees, -1 => -90 degrees.
 * A face move is clockwise when seen from outside:
 *   R = -90 about +x, U = -90 about +y, F = -90 about +z, ...
 */
(function (root) {
  'use strict';

  var COLORS = {
    U: '#f4f4f4',
    D: '#ffd500',
    F: '#00a651',
    B: '#0051ba',
    R: '#c41e3a',
    L: '#ff8c1a'
  };

  var HOME = {
    U: [0, 1, 0], D: [0, -1, 0],
    R: [1, 0, 0], L: [-1, 0, 0],
    F: [0, 0, 1], B: [0, 0, -1]
  };

  // face -> [axis, layer, right-hand-rule sign about the positive axis]
  var FACE_MOVES = {
    U: [1, 1, -1], D: [1, -1, 1],
    R: [0, 1, -1], L: [0, -1, 1],
    F: [2, 1, -1], B: [2, -1, 1],
    M: [0, 0, 1], E: [1, 0, 1], S: [2, 0, -1]
  };

  var NOTATION = new Map();
  Object.keys(FACE_MOVES).forEach(function (face) {
    var def = FACE_MOVES[face];
    NOTATION.set(def[0] + ':' + def[1] + ':' + def[2], face);
    NOTATION.set(def[0] + ':' + def[1] + ':' + -def[2], face + "'");
  });

  function rotate90(v, axis, sign) {
    var x = v[0], y = v[1], z = v[2];
    if (axis === 0) return sign > 0 ? [x, -z, y] : [x, z, -y];
    if (axis === 1) return sign > 0 ? [z, y, -x] : [-z, y, x];
    return sign > 0 ? [-y, x, z] : [y, -x, z];
  }

  function createSolved() {
    var cubies = [];
    for (var x = -1; x <= 1; x++) {
      for (var y = -1; y <= 1; y++) {
        for (var z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          var stickers = [];
          if (x === 1) stickers.push({ normal: [1, 0, 0], color: 'R' });
          if (x === -1) stickers.push({ normal: [-1, 0, 0], color: 'L' });
          if (y === 1) stickers.push({ normal: [0, 1, 0], color: 'U' });
          if (y === -1) stickers.push({ normal: [0, -1, 0], color: 'D' });
          if (z === 1) stickers.push({ normal: [0, 0, 1], color: 'F' });
          if (z === -1) stickers.push({ normal: [0, 0, -1], color: 'B' });
          cubies.push({ pos: [x, y, z], stickers: stickers });
        }
      }
    }
    return { cubies: cubies };
  }

  function turn(cube, axis, layer, sign) {
    for (var i = 0; i < cube.cubies.length; i++) {
      var cubie = cube.cubies[i];
      if (cubie.pos[axis] !== layer) continue;
      cubie.pos = rotate90(cubie.pos, axis, sign);
      for (var j = 0; j < cubie.stickers.length; j++) {
        var sticker = cubie.stickers[j];
        sticker.normal = rotate90(sticker.normal, axis, sign);
      }
    }
  }

  function isSolved(cube) {
    for (var i = 0; i < cube.cubies.length; i++) {
      var stickers = cube.cubies[i].stickers;
      for (var j = 0; j < stickers.length; j++) {
        var sticker = stickers[j];
        var home = HOME[sticker.color];
        if (sticker.normal[0] !== home[0] || sticker.normal[1] !== home[1] || sticker.normal[2] !== home[2]) {
          return false;
        }
      }
    }
    return true;
  }

  function clone(cube) {
    return {
      cubies: cube.cubies.map(function (cubie) {
        return {
          pos: cubie.pos.slice(),
          stickers: cubie.stickers.map(function (sticker) {
            return { normal: sticker.normal.slice(), color: sticker.color };
          })
        };
      })
    };
  }

  function parseScramble(text) {
    return String(text || '').trim().split(/\s+/).filter(Boolean);
  }

  function applyMove(cube, token) {
    if (!token) return;
    var face = token.charAt(0).toUpperCase();
    var def = FACE_MOVES[face];
    if (!def) return;
    var times = token.indexOf('2') !== -1 ? 2 : 1;
    var sign = token.indexOf("'") !== -1 ? -def[2] : def[2];
    for (var i = 0; i < times; i++) turn(cube, def[0], def[1], sign);
  }

  function applyScramble(cube, text) {
    var tokens = parseScramble(text);
    for (var i = 0; i < tokens.length; i++) applyMove(cube, tokens[i]);
  }

  var SCRAMBLE_FACES = ['U', 'D', 'L', 'R', 'F', 'B'];
  var FACE_AXIS = { U: 1, D: 1, L: 0, R: 0, F: 2, B: 2 };
  var SUFFIXES = ['', "'", '2'];

  function generateScramble(length) {
    length = length || 20;
    var moves = [];
    var last = null;
    var lastLast = null;
    while (moves.length < length) {
      var face = SCRAMBLE_FACES[Math.floor(Math.random() * SCRAMBLE_FACES.length)];
      if (face === last) continue;
      if (last && lastLast && FACE_AXIS[face] === FACE_AXIS[last] && FACE_AXIS[last] === FACE_AXIS[lastLast]) continue;
      moves.push(face + SUFFIXES[Math.floor(Math.random() * SUFFIXES.length)]);
      lastLast = last;
      last = face;
    }
    return moves.join(' ');
  }

  function notationFor(axis, layer, sign) {
    return NOTATION.get(axis + ':' + layer + ':' + sign) || null;
  }

  root.Cube = {
    COLORS: COLORS,
    HOME: HOME,
    FACE_MOVES: FACE_MOVES,
    createSolved: createSolved,
    clone: clone,
    turn: turn,
    isSolved: isSolved,
    applyMove: applyMove,
    applyScramble: applyScramble,
    parseScramble: parseScramble,
    generateScramble: generateScramble,
    notationFor: notationFor
  };
})(typeof window !== 'undefined' ? window : globalThis);
