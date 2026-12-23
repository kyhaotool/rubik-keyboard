/*
 * app.js - Rubik Keys: 3x3 cube solved with the keyboard.
 * Default bindings reproduce the csTimer.net virtual-cube keyboard layout,
 * and can be remapped from the settings dialog.
 */
(function () {
  'use strict';

  var Cube = window.Cube;
  var Renderer = window.Renderer;
  var Lcd = window.Lcd;

  var STORAGE_KEY = 'rubik-keyboard.settings.v1';
  var SOLVES_KEY = 'rubik-keyboard.solves.v1';
  var MOVES = ['U', "U'", 'D', "D'", 'L', "L'", 'R', "R'", 'F', "F'", 'B', "B'"];
  var FACES = ['U', 'D', 'L', 'R', 'F', 'B'];

  // Exactly the csTimer.net virtual cube keyboard defaults:
  //   U: J/F  D: S/L  L: D/E  R: I/K  F: H/G  B: W/O
  var DEFAULT_KEYMAP = {
    U: 'j', "U'": 'f',
    D: 's', "D'": 'l',
    L: 'd', "L'": 'e',
    R: 'i', "R'": 'k',
    F: 'h', "F'": 'g',
    B: 'w', "B'": 'o'
  };

  var PALETTES = {
    classic: {
      label: 'Classic',
      body: '#0f1116',
      colors: { U: '#f4f4f4', D: '#ffd500', F: '#00a651', B: '#0051ba', R: '#c41e3a', L: '#ff8c1a' }
    },
    cstimer: {
      label: 'csTimer Classic',
      body: '#111827',
      colors: { U: '#ffffff', D: '#ffe100', F: '#00c853', B: '#0b5fff', R: '#ff2d2d', L: '#ff9500' }
    },
    pastel: {
      body: '#3a3340',
      colors: { U: '#fff6e5', D: '#ffe08a', F: '#a8e6b8', B: '#a9c8f5', R: '#f5a9a9', L: '#ffc9a1' }
    },
    neon: {
      body: '#05060a',
      colors: { U: '#f2f7ff', D: '#ffe600', F: '#00ff95', B: '#2f7bff', R: '#ff2d55', L: '#ff8c00' }
    },
    colorblind: {
      body: '#101010',
      colors: { U: '#ffffff', D: '#f0e442', F: '#009e73', B: '#0072b2', R: '#d55e00', L: '#e69f00' }
    },
    ocean: {
      body: '#06263a',
      colors: { U: '#e8fbff', D: '#ffd166', F: '#06d6a0', B: '#118ab2', R: '#ef476f', L: '#ff9f1c' }
    }
  };

  var VIEWS = {
    iso: { yaw: -35 * Math.PI / 180, pitch: 30 * Math.PI / 180 },
    U: { yaw: 0, pitch: Math.PI / 2 },
    D: { yaw: 0, pitch: -Math.PI / 2 },
    L: { yaw: Math.PI / 2, pitch: 0 },
    R: { yaw: -Math.PI / 2, pitch: 0 },
    F: { yaw: 0, pitch: 0 },
    B: { yaw: Math.PI, pitch: 0 }
  };

  var DEFAULT_CUSTOM_COLORS = {
    U: '#f4f4f4', D: '#ffd500', F: '#00a651', B: '#0051ba', R: '#c41e3a', L: '#ff8c1a'
  };

  function $(id) { return document.getElementById(id); }

  var el = {
    viewButtons: $('view-buttons'),
    viewAngle: $('view-angle'),
    customColors: $('custom-colors'),
    customColorGrid: $('custom-color-grid'),
    canvas: $('cube-canvas'),
    status: $('cube-status'),
    scrambleText: $('scramble-text'),
    moveHistory: $('move-history'),
    moveCount: $('move-count'),
    timerDisplay: $('timer-display'),
    timerState: $('timer-state'),
    sessCurrent: $('sess-current'),
    sessBest: $('sess-best'),
    sessCount: $('sess-count'),
    sessMean: $('sess-mean'),
    sessHistory: $('sess-history'),
    keyGuide: $('key-guide'),
    btnScramble: $('btn-scramble'),
    btnApplyScramble: $('btn-apply-scramble'),
    btnUndo: $('btn-undo'),
    btnReset: $('btn-reset'),
    btnSettings: $('btn-settings'),
    btnSettings2: $('btn-settings-2'),
    modal: $('modal-settings'),
    btnCloseSettings: $('btn-close-settings'),
    btnDoneSettings: $('btn-done-settings'),
    btnResetKeys: $('btn-reset-keys'),
    keymapTable: $('keymap-table'),
    keymapMsg: $('keymap-msg'),
    settingPalette: $('setting-palette'),
    settingTheme: $('setting-theme'),
    settingAutoTimer: $('setting-autotimer'),
    optAutoTimer: $('opt-autotimer')
  };

  var settings = {
    keymap: Object.assign({}, DEFAULT_KEYMAP),
    palette: 'cstimer',
    customColors: Object.assign({}, DEFAULT_CUSTOM_COLORS),
    theme: 'pink',
    autoTimer: true
  };

  var app = {
    viewAnim: null,
    solves: [],
    cube: Cube.createSolved(),
    scrambleText: '',
    cubeMoves: [],
    pendingUndo: false,
    renderer: null,
    timer: {
      state: 'idle',
      startAt: 0,
      elapsed: 0,
      raf: null,
      lcd: null
    }
  };

  var capturingMove = null;
  var reverseMap = {};

  // ---------- settings persistence ----------

  function loadSettings() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      if (data.keymap && typeof data.keymap === 'object') {
        for (var i = 0; i < MOVES.length; i++) {
          var move = MOVES[i];
          if (typeof data.keymap[move] === 'string') {
            settings.keymap[move] = normalizeStoredKey(data.keymap[move]);
          }
        }
      }
      if (typeof data.palette === 'string' && (data.palette === 'custom' || Object.prototype.hasOwnProperty.call(PALETTES, data.palette))) {
        settings.palette = data.palette;
      }
      if (data.customColors && typeof data.customColors === 'object') {
        for (var c = 0; c < FACES.length; c++) {
          var face = FACES[c];
          var color = data.customColors[face];
          if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) {
            settings.customColors[face] = color.toLowerCase();
          }
        }
      }
      if (data.theme === 'pink' || data.theme === 'blue') settings.theme = data.theme;
      if (typeof data.autoTimer === 'boolean') settings.autoTimer = data.autoTimer;
    } catch (err) {
      // ignore corrupt storage, fall back to defaults
    }
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (err) {
      // storage might be unavailable (private mode / quota); app still works
    }
  }

  function loadSolves() {
    try {
      var raw = window.localStorage.getItem(SOLVES_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) {
        app.solves = arr.filter(function (n) {
          return typeof n === 'number' && isFinite(n) && n > 0;
        }).slice(-500);
      }
    } catch (err) {
      app.solves = [];
    }
  }

  function saveSolves() {
    try {
      window.localStorage.setItem(SOLVES_KEY, JSON.stringify(app.solves));
    } catch (err) {
      // ignore storage failures
    }
  }

  function normalizeStoredKey(key) {
    if (!key) return '';
    if (key === 'Space' || key === ' ') return 'Space';
    if (key.length === 1) return key.toLowerCase();
    return key;
  }

  function rebuildReverseMap() {
    reverseMap = Object.create(null);
    for (var i = 0; i < MOVES.length; i++) {
      var move = MOVES[i];
      var key = settings.keymap[move];
      if (key && !reverseMap[key]) reverseMap[key] = move;
    }
  }

  // ---------- timer ----------

  function formatTime(ms) {
    if (!isFinite(ms) || ms < 0) ms = 0;
    if (ms < 60000) return (ms / 1000).toFixed(2);
    var m = Math.floor(ms / 60000);
    var s = Math.floor((ms % 60000) / 1000);
    var cs = Math.floor((ms % 1000) / 10);
    return m + ':' + (s < 10 ? '0' : '') + s + '.' + (cs < 10 ? '0' : '') + cs;
  }

  function setTimerDisplay(ms) {
    var text = formatTime(ms);
    if (app.timer.lcd) app.timer.lcd.set(text);
    el.timerDisplay.setAttribute('aria-label', text + ' giây');
    el.timerDisplay.dataset.value = text;
  }

  function timerPill(state) {
    el.timerState.classList.remove('running', 'done');
    if (state === 'running') {
      el.timerState.textContent = 'Đang chạy';
      el.timerState.classList.add('running');
    } else if (state === 'stopped') {
      el.timerState.textContent = 'Hoàn thành';
      el.timerState.classList.add('done');
    } else {
      el.timerState.textContent = 'Sẵn sàng';
    }
  }

  function tickTimer() {
    if (app.timer.state !== 'running') return;
    var now = performance.now();
    app.timer.elapsed = now - app.timer.startAt;
    setTimerDisplay(app.timer.elapsed);
    if (el.sessCurrent) el.sessCurrent.textContent = formatTime(app.timer.elapsed);
    app.timer.raf = requestAnimationFrame(tickTimer);
  }

  function startTimer() {
    if (app.timer.state === 'running') return;
    app.timer.state = 'running';
    app.timer.startAt = performance.now() - app.timer.elapsed;
    timerPill('running');
    app.timer.raf = requestAnimationFrame(tickTimer);
  }

  function stopTimer() {
    if (app.timer.state !== 'running') return;
    cancelAnimationFrame(app.timer.raf);
    app.timer.raf = null;
    app.timer.elapsed = performance.now() - app.timer.startAt;
    app.timer.state = 'stopped';
    setTimerDisplay(app.timer.elapsed);
    timerPill('stopped');
  }

  function resetTimer() {
    if (app.timer.raf) cancelAnimationFrame(app.timer.raf);
    app.timer.raf = null;
    app.timer.state = 'idle';
    app.timer.elapsed = 0;
    setTimerDisplay(0);
    timerPill('idle');
    renderSession();
  }

  function recordSolve(ms) {
    if (!isFinite(ms) || ms <= 0) return;
    app.solves.push(Math.round(ms));
    if (app.solves.length > 500) app.solves.splice(0, app.solves.length - 500);
    saveSolves();
    renderSession();
  }

  function renderSession() {
    var solves = app.solves;
    var count = solves.length;
    var best = count ? Math.min.apply(null, solves) : null;
    var mean = count
      ? solves.reduce(function (sum, value) { return sum + value; }, 0) / count
      : null;

    if (el.sessCount) el.sessCount.textContent = String(count);
    if (el.sessBest) el.sessBest.textContent = best === null ? '-' : formatTime(best);
    if (el.sessMean) el.sessMean.textContent = mean === null ? '-' : formatTime(mean);
    if (app.timer.state !== 'running' && el.sessCurrent) {
      el.sessCurrent.textContent = count ? formatTime(solves[count - 1]) : '-';
    }
    renderSolveHistory(best);
  }

  function renderSolveHistory(best) {
    if (!el.sessHistory) return;
    el.sessHistory.textContent = '';
    if (!app.solves.length) {
      var empty = document.createElement('div');
      empty.className = 'solve-empty';
      empty.textContent = 'Chưa có lần giải nào';
      el.sessHistory.appendChild(empty);
      return;
    }
    var start = Math.max(0, app.solves.length - 60);
    for (var i = app.solves.length - 1; i >= start; i--) {
      var row = document.createElement('div');
      row.className = 'solve-row' + (app.solves[i] === best ? ' best' : '');
      var idx = document.createElement('span');
      idx.className = 'solve-idx';
      idx.textContent = (i + 1) + '.';
      var tm = document.createElement('span');
      tm.className = 'solve-time';
      tm.textContent = formatTime(app.solves[i]);
      row.appendChild(idx);
      row.appendChild(tm);
      el.sessHistory.appendChild(row);
    }
  }

  // ---------- cube / renderer ----------

  function paletteFor(name) {
    if (name === 'custom') {
      return { body: '#0f1116', colors: Object.assign({}, settings.customColors) };
    }
    return PALETTES[name] || PALETTES.classic;
  }

  function applyTheme(name) {
    if (name !== 'blue') name = 'pink';
    settings.theme = name;
    document.body.dataset.theme = name;
    if (el.settingTheme) el.settingTheme.value = name;
  }

  function applyPalette(name) {
    if (name !== 'custom' && !PALETTES[name]) name = 'classic';
    settings.palette = name;
    if (app.renderer) app.renderer.setPalette(paletteFor(name));
    if (el.settingPalette) el.settingPalette.value = name;
    if (el.customColors) el.customColors.hidden = name !== 'custom';
    syncCustomColorInputs();
  }

  function syncCustomColorInputs() {
    if (!el.customColorGrid) return;
    var inputs = el.customColorGrid.querySelectorAll('input[type="color"]');
    for (var i = 0; i < inputs.length; i++) {
      var face = inputs[i].dataset.face;
      inputs[i].value = settings.customColors[face];
      var hex = el.customColorGrid.querySelector('.color-hex[data-face="' + face + '"]');
      if (hex) hex.textContent = settings.customColors[face];
    }
  }

  function buildCustomColorGrid() {
    if (!el.customColorGrid) return;
    el.customColorGrid.textContent = '';
    FACES.forEach(function (face) {
      var label = document.createElement('label');
      label.className = 'color-field';

      var input = document.createElement('input');
      input.type = 'color';
      input.dataset.face = face;
      input.value = settings.customColors[face];
      input.setAttribute('aria-label', 'Màu mặt ' + face);
      input.addEventListener('input', function () {
        settings.customColors[face] = input.value.toLowerCase();
        if (settings.palette !== 'custom') {
          settings.palette = 'custom';
          el.settingPalette.value = 'custom';
          el.customColors.hidden = false;
        }
        if (app.renderer) app.renderer.setPalette(paletteFor('custom'));
        var hex = el.customColorGrid.querySelector('.color-hex[data-face="' + face + '"]');
        if (hex) hex.textContent = input.value.toLowerCase();
        saveSettings();
      });

      var name = document.createElement('span');
      name.textContent = 'Mặt ' + face;
      var hex = document.createElement('span');
      hex.className = 'color-hex';
      hex.dataset.face = face;
      hex.textContent = settings.customColors[face];

      label.appendChild(input);
      label.appendChild(name);
      label.appendChild(hex);
      el.customColorGrid.appendChild(label);
    });
  }

  function setView(name, animate) {
    var target = VIEWS[name];
    if (!target) return;
    if (app.viewAnim) {
      cancelAnimationFrame(app.viewAnim);
      app.viewAnim = null;
    }
    var buttons = el.viewButtons ? el.viewButtons.querySelectorAll('.view-btn') : [];
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', buttons[i].dataset.view === name);
    }
    if (el.viewAngle) el.viewAngle.textContent = name === 'iso' ? '3D' : 'Mặt ' + name;

    if (!app.renderer) return;
    var startYaw = app.renderer.yaw;
    var startPitch = app.renderer.pitch;
    var dyaw = Math.atan2(Math.sin(target.yaw - startYaw), Math.cos(target.yaw - startYaw));
    var dpitch = target.pitch - startPitch;

    if (!animate) {
      app.renderer.yaw = target.yaw;
      app.renderer.pitch = target.pitch;
      app.renderer.requestRender();
      return;
    }

    var start = performance.now();
    var duration = 260;
    function step(now) {
      var t = Math.min(1, (now - start) / duration);
      var eased = 1 - Math.pow(1 - t, 3);
      app.renderer.yaw = startYaw + dyaw * eased;
      app.renderer.pitch = startPitch + dpitch * eased;
      app.renderer.requestRender();
      if (t < 1) app.viewAnim = requestAnimationFrame(step);
      else app.viewAnim = null;
    }
    app.viewAnim = requestAnimationFrame(step);
  }

  function flashKeyHint(move) {
    var hints = document.querySelectorAll('.key-hint[data-key-move="' + cssEscape(move) + '"]');
    for (var i = 0; i < hints.length; i++) {
      (function (hint) {
        hint.classList.add('hit');
        setTimeout(function () { hint.classList.remove('hit'); }, 150);
      })(hints[i]);
    }
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function handleMoveStart(move) {
    if (app.pendingUndo) return;
    if (settings.autoTimer && app.cube.scrambled && app.cubeMoves.length === 0 && app.timer.state === 'idle') {
      startTimer();
    }
    if (app.timer.state === 'running') {
      var shadow = Cube.clone(app.cube);
      Cube.turn(shadow, move.axis, move.layer, move.sign);
      if (Cube.isSolved(shadow)) stopTimer();
    }
  }

  function handleTurn(move) {
    var isUndo = app.pendingUndo;
    if (isUndo) {
      app.pendingUndo = false;
    } else {
      app.cubeMoves.push({
        axis: move.axis,
        layer: move.layer,
        sign: move.sign,
        notation: Cube.notationFor(move.axis, move.layer, move.sign) || '?'
      });
    }

    var solved = Cube.isSolved(app.cube);
    if (!solved && !app.cube.scrambled) app.cube.scrambled = true;
    if (solved) {
      var justSolved = app.cube.scrambled && !isUndo;
      app.cube.scrambled = false;
      if (justSolved) {
        if (app.timer.state === 'running') stopTimer();
        if (app.timer.state === 'stopped' && app.timer.elapsed > 0) recordSolve(app.timer.elapsed);
        app.renderer.burst();
      }
    }
    renderCubeMeta(solved, justSolved);
  }

  function renderCubeMeta(solved, justSolved) {
    solved = solved === undefined ? Cube.isSolved(app.cube) : solved;
    var status = el.status;

    status.classList.remove('ok', 'busy', 'solving', 'pop');
    if (solved) {
      status.textContent = justSolved ? 'Đã giải xong! 🎉' : 'Đã giải';
      status.classList.add('ok');
      if (justSolved) {
        void status.offsetWidth;
        status.classList.add('pop');
      }
    } else if (app.cubeMoves.length > 0) {
      status.textContent = 'Đang giải…';
      status.classList.add('solving');
    } else {
      status.textContent = app.cube.scrambled ? 'Đã xáo trộn' : 'Đang xáo trộn…';
      status.classList.add('busy');
    }

    el.moveCount.textContent = String(app.cubeMoves.length);
    el.moveHistory.textContent = '';
    app.cubeMoves.slice(-30).forEach(function (move) {
      var chip = document.createElement('span');
      chip.className = 'move-chip';
      chip.textContent = move.notation;
      el.moveHistory.appendChild(chip);
    });
    el.moveHistory.scrollLeft = el.moveHistory.scrollWidth;
    el.btnUndo.disabled = app.cubeMoves.length === 0;
  }

  function moveToAxisSign(token) {
    var face = token.charAt(0);
    var def = Cube.FACE_MOVES[face];
    if (!def) return null;
    var sign = token.indexOf("'") !== -1 ? -def[2] : def[2];
    return { axis: def[0], layer: def[1], sign: sign };
  }

  function performMove(token) {
    if (capturingMove) return;
    var m = moveToAxisSign(token);
    if (!m) return;

    if (!app.cube.scrambled && app.cubeMoves.length === 0 && Cube.isSolved(app.cube)) {
      app.cube.scrambled = true;
    }
    var queued = app.renderer.animateTurn(m.axis, m.layer, m.sign);
    if (!queued) return;
    flashKeyHint(token);
  }

  function applyScrambleToCube(text) {
    if (!text) return;
    app.renderer.cancel();
    app.cube.cubies = Cube.createSolved().cubies;
    Cube.applyScramble(app.cube, text);
    app.cube.scrambled = !Cube.isSolved(app.cube);
    app.cubeMoves = [];
    app.pendingUndo = false;
    resetTimer();
    renderCubeMeta();
    app.renderer.requestRender();
  }

  function newScramble() {
    app.scrambleText = Cube.generateScramble(20);
    el.scrambleText.textContent = app.scrambleText;
    applyScrambleToCube(app.scrambleText);
  }

  function resetCube() {
    app.renderer.cancel();
    app.cube.cubies = Cube.createSolved().cubies;
    app.cube.scrambled = false;
    app.cubeMoves = [];
    app.pendingUndo = false;
    resetTimer();
    renderCubeMeta();
    app.renderer.requestRender();
  }

  function undoLast() {
    if (!app.cubeMoves.length) return;
    if (app.renderer.isBusy()) return;
    var last = app.cubeMoves[app.cubeMoves.length - 1];
    app.pendingUndo = true;
    if (!app.renderer.animateTurn(last.axis, last.layer, -last.sign)) {
      app.pendingUndo = false;
      return;
    }
    app.cubeMoves.pop();
    renderCubeMeta();
  }

  // ---------- key guide ----------

  function displayKey(key) {
    if (!key) return '—';
    if (key === 'Space') return 'SPACE';
    if (key.length === 1) return key.toUpperCase();
    return key;
  }

  function renderKeyGuide() {
    el.keyGuide.textContent = '';
    FACES.forEach(function (face) {
      var row = document.createElement('div');
      row.className = 'face-row';

      var badge = document.createElement('span');
      badge.className = 'face-badge ' + face;
      badge.textContent = face;
      row.appendChild(badge);

      var keys = document.createElement('span');
      keys.className = 'face-keys';

      ['', "'"].forEach(function (suffix, idx) {
        if (idx > 0) {
          var sep = document.createElement('span');
          sep.className = 'dim';
          sep.textContent = '/';
          keys.appendChild(sep);
        }
        var move = face + suffix;
        var hint = document.createElement('span');
        hint.className = 'key-hint';
        hint.dataset.keyMove = move;
        hint.title = move + (suffix ? ' (ngược chiều kim đồng hồ)' : ' (thuận chiều kim đồng hồ)');

        var kbd = document.createElement('kbd');
        var key = settings.keymap[move];
        kbd.textContent = displayKey(key);
        if (!key) kbd.classList.add('kbd-empty');
        hint.appendChild(kbd);
        keys.appendChild(hint);
      });

      row.appendChild(keys);
      el.keyGuide.appendChild(row);
    });
  }

  // ---------- settings modal ----------

  function renderKeymapTable() {
    el.keymapTable.textContent = '';
    FACES.forEach(function (face) {
      var row = document.createElement('div');
      row.className = 'keymap-row';

      var name = document.createElement('span');
      name.className = 'face-name';
      name.textContent = face;
      row.appendChild(name);

      ['', "'"].forEach(function (suffix) {
        var move = face + suffix;
        var label = document.createElement('span');
        label.className = 'move-label';
        label.textContent = suffix ? 'ngược' : 'thuận';
        row.appendChild(label);

        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'key-btn';
        btn.dataset.move = move;
        btn.textContent = displayKey(settings.keymap[move]);
        if (!settings.keymap[move]) btn.classList.add('empty');
        btn.addEventListener('click', function () {
          beginCapture(move);
        });
        row.appendChild(btn);
      });

      el.keymapTable.appendChild(row);
    });
  }

  function updateKeymapUI() {
    rebuildReverseMap();
    renderKeyGuide();
    renderKeymapTable();
  }

  function beginCapture(move) {
    capturingMove = move;
    var buttons = el.keymapTable.querySelectorAll('.key-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.remove('capturing');
      if (buttons[i].dataset.move === move) {
        buttons[i].classList.add('capturing');
        buttons[i].textContent = '… nhấn phím';
      }
    }
    el.keymapMsg.textContent = 'Đang chờ phím cho ' + move + ' — Esc để huỷ, Backspace/Delete để xoá phím.';
  }

  function endCapture() {
    capturingMove = null;
    renderKeymapTable();
  }

  function assignKey(move, key) {
    key = normalizeStoredKey(key);
    var previousOwner = null;
    if (key) {
      for (var i = 0; i < MOVES.length; i++) {
        var other = MOVES[i];
        if (other !== move && settings.keymap[other] === key) {
          settings.keymap[other] = '';
          previousOwner = other;
        }
      }
    }
    settings.keymap[move] = key;
    saveSettings();
    updateKeymapUI();
    el.keymapMsg.textContent = key
      ? 'Đã gán phím ' + displayKey(key) + ' cho ' + move + (previousOwner ? ' (gỡ khỏi ' + previousOwner + ')' : '') + '.'
      : 'Đã xoá phím của ' + move + '.';
  }

  function handleCaptureKey(e) {
    e.preventDefault();
    e.stopPropagation();
    var move = capturingMove;
    if (!move) return;

    if (e.key === 'Escape') {
      endCapture();
      el.keymapMsg.textContent = 'Đã huỷ gán phím.';
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      assignKey(move, '');
      endCapture();
      return;
    }
    var key = keyFromEvent(e);
    if (!key) return;
    assignKey(move, key);
    endCapture();
  }

  function openSettings() {
    capturingMove = null;
    el.keymapMsg.textContent = '';
    el.settingPalette.value = settings.palette;
    if (el.settingTheme) el.settingTheme.value = settings.theme;
    el.customColors.hidden = settings.palette !== 'custom';
    syncCustomColorInputs();
    renderKeymapTable();
    el.modal.hidden = false;
    syncAutoTimerControls();
  }

  function closeSettings() {
    capturingMove = null;
    el.modal.hidden = true;
  }

  function syncAutoTimerControls() {
    el.settingAutoTimer.checked = settings.autoTimer;
    el.optAutoTimer.checked = settings.autoTimer;
  }

  // ---------- keyboard ----------

  function keyFromEvent(e) {
    var k = e.key;
    if (!k) return '';
    if (k === 'Shift' || k === 'Control' || k === 'Alt' || k === 'Meta' || k === 'CapsLock') return '';
    if (k.length === 1) return k.toLowerCase();
    if (k === ' ') return 'Space';
    return k;
  }

  function isTypingTarget(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  function onKeyDown(e) {
    if (!el.modal.hidden) {
      if (capturingMove) {
        handleCaptureKey(e);
        return;
      }
      if (e.key === 'Escape') closeSettings();
      return;
    }

    if (isTypingTarget(e.target)) return;

    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoLast();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.repeat) return;

    var key = keyFromEvent(e);
    if (!key) return;

    var move = reverseMap[key];
    if (move) {
      e.preventDefault();
      performMove(move);
      return;
    }

    if (key === 'n') {
      e.preventDefault();
      newScramble();
      return;
    }
    if (key === 'Backspace') {
      e.preventDefault();
      undoLast();
    }
  }

  // ---------- init ----------

  function bindButton(btn, handler) {
    btn.addEventListener('click', function (e) {
      handler(e);
      if (btn.tagName === 'BUTTON') btn.blur();
    });
  }

  loadSettings();
  loadSolves();
  rebuildReverseMap();
  applyTheme(settings.theme);
  app.timer.lcd = new Lcd(el.timerDisplay);
  setTimerDisplay(0);
  timerPill('idle');

  app.renderer = new Renderer(el.canvas, app.cube, {
    onTurn: handleTurn,
    onMoveStart: handleMoveStart
  });
  buildCustomColorGrid();
  applyPalette(settings.palette);

  renderKeyGuide();
  syncAutoTimerControls();

  var viewBtns = el.viewButtons.querySelectorAll('.view-btn');
  for (var vi = 0; vi < viewBtns.length; vi++) {
    (function (btn) {
      btn.addEventListener('click', function () {
        setView(btn.dataset.view, true);
        btn.blur();
      });
    })(viewBtns[vi]);
  }

  bindButton(el.btnScramble, newScramble);
  bindButton(el.btnApplyScramble, function () { applyScrambleToCube(app.scrambleText); });
  bindButton(el.btnUndo, undoLast);
  bindButton(el.btnReset, resetCube);
  bindButton(el.btnSettings, openSettings);
  bindButton(el.btnSettings2, openSettings);
  bindButton(el.btnCloseSettings, closeSettings);
  bindButton(el.btnDoneSettings, closeSettings);
  bindButton(el.btnResetKeys, function () {
    settings.keymap = Object.assign({}, DEFAULT_KEYMAP);
    saveSettings();
    updateKeymapUI();
    el.keymapMsg.textContent = 'Đã khôi phục bộ phím mặc định của csTimer.net.';
  });

  var backdrops = el.modal.querySelectorAll('[data-close]');
  for (var i = 0; i < backdrops.length; i++) {
    backdrops[i].addEventListener('click', closeSettings);
  }

  el.settingPalette.addEventListener('change', function () {
    applyPalette(el.settingPalette.value);
    saveSettings();
  });

  if (el.settingTheme) {
    el.settingTheme.addEventListener('change', function () {
      applyTheme(el.settingTheme.value);
      saveSettings();
    });
  }

  function onAutoTimerChange(checked) {
    settings.autoTimer = !!checked;
    syncAutoTimerControls();
    saveSettings();
  }
  el.settingAutoTimer.addEventListener('change', function () { onAutoTimerChange(el.settingAutoTimer.checked); });
  el.optAutoTimer.addEventListener('change', function () { onAutoTimerChange(el.optAutoTimer.checked); });

  window.addEventListener('keydown', onKeyDown);

  // start with a fresh scramble so the first key press immediately does something useful
  newScramble();

  // test / debugging hook
  window.RK = {
    app: app,
    settings: settings,
    renderer: app.renderer,
    performMove: performMove,
    newScramble: newScramble,
    resetCube: resetCube,
    undoLast: undoLast,
    openSettings: openSettings,
    closeSettings: closeSettings,
    setView: setView,
    renderSession: renderSession,
    recordSolve: recordSolve,
    DEFAULT_KEYMAP: DEFAULT_KEYMAP,
    VIEWS: VIEWS
  };
})();
