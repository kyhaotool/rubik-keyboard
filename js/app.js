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
  var SOLVES_KEY = 'rubik-keyboard.solves.v2';
  var LEGACY_SOLVES_KEY = 'rubik-keyboard.solves.v1';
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
    optAutoTimer: $('opt-autotimer'),
    btnExportJson: $('btn-export-json'),
    btnClearSolves: $('btn-clear-solves'),
    importJsonFile: $('import-json-file'),
    dataMsg: $('data-msg'),
    modalSolve: $('modal-solve'),
    solveTitle: $('solve-title'),
    solveDetail: $('solve-detail'),
    btnCloseSolve: $('btn-close-solve'),
    btnDoneSolve: $('btn-done-solve')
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
    solveScramble: '',
    cubeMoves: [],
    inputLog: [],
    pendingMeta: [],
    solveStartAt: 0,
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

  function normalizeSolve(raw) {
    if (typeof raw === 'number' && isFinite(raw) && raw > 0) {
      return {
        time: Math.round(raw), penalty: 0, scramble: '', comment: '',
        moves: [], inputs: [], moveCount: 0, date: 0
      };
    }
    // csTimer.net solve tuple: [timeArray, scramble, comment, dateSec, extra]
    // timeArray = [penalty (0 | 2000 | -1), timeMs, ...splits]
    // extra = [movesString, puzzleType, moveCount, ...]
    if (Array.isArray(raw)) {
      var ta = Array.isArray(raw[0]) ? raw[0] : [0, raw[0]];
      var penalty = typeof ta[0] === 'number' ? ta[0] : 0;
      var time = typeof ta[1] === 'number' ? ta[1] : 0;
      if (!(time > 0)) return null;
      var extra = Array.isArray(raw[4]) ? raw[4] : [];
      var movesStr = typeof extra[0] === 'string' ? extra[0] : '';
      var moves = movesStr ? movesStr.trim().split(/\s+/).filter(Boolean) : [];
      var inputs = Array.isArray(extra[3]) ? extra[3].filter(function (x) {
        return x && typeof x === 'object';
      }).map(function (x) {
        return { key: String(x.key || ''), move: String(x.move || ''), t: Number(x.t) || 0 };
      }) : [];
      return {
        time: Math.round(time),
        penalty: penalty,
        scramble: typeof raw[1] === 'string' ? raw[1] : '',
        comment: typeof raw[2] === 'string' ? raw[2] : '',
        date: typeof raw[3] === 'number' ? raw[3] : 0,
        moves: moves,
        moveCount: typeof extra[2] === 'number' ? extra[2] : moves.length,
        inputs: inputs
      };
    }
    if (raw && typeof raw === 'object') {
      var t2 = typeof raw.time === 'number' ? raw.time : 0;
      if (!(t2 > 0)) return null;
      var moves2 = Array.isArray(raw.moves) ? raw.moves.map(String) : [];
      var inputs2 = Array.isArray(raw.inputs) ? raw.inputs.filter(function (x) {
        return x && typeof x === 'object';
      }).map(function (x) {
        return { key: String(x.key || ''), move: String(x.move || ''), t: Number(x.t) || 0 };
      }) : [];
      return {
        time: Math.round(t2),
        penalty: typeof raw.penalty === 'number' ? raw.penalty : 0,
        scramble: typeof raw.scramble === 'string' ? raw.scramble : '',
        comment: typeof raw.comment === 'string' ? raw.comment : '',
        date: typeof raw.date === 'number' ? raw.date : Math.round((Date.now() - t2) / 1000),
        moves: moves2,
        moveCount: typeof raw.moveCount === 'number' ? raw.moveCount : moves2.length,
        inputs: inputs2
      };
    }
    return null;
  }

  function loadSolves() {
    var migrated = false;
    try {
      var raw = window.localStorage.getItem(SOLVES_KEY);
      if (!raw) {
        raw = window.localStorage.getItem(LEGACY_SOLVES_KEY);
        migrated = !!raw;
      }
      var arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) {
        app.solves = arr.map(normalizeSolve).filter(Boolean).slice(-500);
      }
      if (migrated && app.solves.length) saveSolves();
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

  // csTimer.net export/import compatible representation
  function toCsTimerSolve(record) {
    var moves = Array.isArray(record.moves) ? record.moves : [];
    var extra = [
      moves.join(' '),
      '333',
      typeof record.moveCount === 'number' ? record.moveCount : moves.length,
      Array.isArray(record.inputs) ? record.inputs : []
    ];
    return [
      [typeof record.penalty === 'number' ? record.penalty : 0, record.time],
      record.scramble || '',
      record.comment || '',
      record.date || Math.round((Date.now() - record.time) / 1000),
      extra
    ];
  }

  function buildCsTimerExport() {
    var session = app.solves.map(toCsTimerSolve);
    return {
      session1: session,
      properties: {
        sessionN: 1,
        session: 1,
        scrType: '333',
        sessionData: JSON.stringify({
          1: { name: 'Rubik Keys', opt: { scrType: '333', phases: 1 }, rank: 1 }
        })
      }
    };
  }

  function parseCsTimerImport(data) {
    var records = [];
    if (!data || typeof data !== 'object') return records;
    var keys = Object.keys(data).filter(function (k) { return /^session\d+$/.test(k); });
    keys.sort(function (a, b) {
      return parseInt(a.slice(7), 10) - parseInt(b.slice(7), 10);
    });
    keys.forEach(function (key) {
      var arr = data[key];
      if (typeof arr === 'string') {
        try { arr = JSON.parse(arr); } catch (err) { return; }
      }
      if (!Array.isArray(arr)) return;
      arr.forEach(function (entry) {
        var rec = normalizeSolve(entry);
        if (rec) records.push(rec);
      });
    });
    return records;
  }

  function exportCsTimerJson() {
    var payload = buildCsTimerExport();
    var text = JSON.stringify(payload, null, 2);
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'rubik-keys-cstimer-session.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    } catch (err) {
      // download might be blocked; still expose JSON via RK
    }
    if (el.dataMsg) el.dataMsg.textContent = 'Đã xuất ' + app.solves.length + ' lần giải (JSON kiểu csTimer.net).';
    return payload;
  }

  function importCsTimerData(data) {
    var records = parseCsTimerImport(data);
    if (!records.length) throw new Error('Không tìm thấy dữ liệu session hợp lệ.');
    app.solves = records.slice(-500);
    saveSolves();
    renderSession();
    if (el.dataMsg) el.dataMsg.textContent = 'Đã nhập ' + app.solves.length + ' lần giải.';
    return app.solves.length;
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
    var wasReset = app.timer.elapsed === 0;
    app.timer.startAt = performance.now() - app.timer.elapsed;
    if (wasReset) app.solveStartAt = app.timer.startAt;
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

  function recordSolve(ms, details) {
    if (!isFinite(ms) || ms <= 0) return null;
    details = details || {};
    var record = {
      time: Math.round(ms),
      penalty: 0,
      scramble: typeof details.scramble === 'string' ? details.scramble : '',
      comment: '',
      moves: Array.isArray(details.moves) ? details.moves.map(String) : [],
      inputs: Array.isArray(details.inputs) ? details.inputs.map(function (x) {
        return { key: String(x.key || ''), move: String(x.move || ''), t: Number(x.t) || 0 };
      }) : [],
      date: Math.round((Date.now() - ms) / 1000)
    };
    record.moveCount = record.moves.length;
    app.solves.push(record);
    if (app.solves.length > 500) app.solves.splice(0, app.solves.length - 500);
    saveSolves();
    renderSession();
    return record;
  }

  function renderSession() {
    var solves = app.solves;
    var count = solves.length;
    var times = solves.map(function (s) { return s.time; });
    var best = count ? Math.min.apply(null, times) : null;
    var mean = count
      ? times.reduce(function (sum, value) { return sum + value; }, 0) / count
      : null;

    if (el.sessCount) el.sessCount.textContent = String(count);
    if (el.sessBest) el.sessBest.textContent = best === null ? '-' : formatTime(best);
    if (el.sessMean) el.sessMean.textContent = mean === null ? '-' : formatTime(mean);
    if (app.timer.state !== 'running' && el.sessCurrent) {
      el.sessCurrent.textContent = count ? formatTime(solves[count - 1].time) : '-';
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
      let row = document.createElement('button');
      row.type = 'button';
      row.className = 'solve-row' + (app.solves[i].time === best ? ' best' : '');
      row.dataset.index = String(i);
      row.title = 'Xem chi tiết lần giải (thời gian, scramble, phím đã bấm)';
      var idx = document.createElement('span');
      idx.className = 'solve-idx';
      idx.textContent = (i + 1) + '.';
      var tm = document.createElement('span');
      tm.className = 'solve-time';
      tm.textContent = formatTime(app.solves[i].time);
      row.appendChild(idx);
      row.appendChild(tm);
      row.addEventListener('click', function () {
        openSolveDetail(Number(row.dataset.index));
        row.blur();
      });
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
      var notation = Cube.notationFor(move.axis, move.layer, move.sign) || '?';
      var meta = app.pendingMeta.shift() || null;
      app.cubeMoves.push({
        axis: move.axis,
        layer: move.layer,
        sign: move.sign,
        notation: notation
      });
      var inputAt = 0;
      if (meta && app.solveStartAt) {
        inputAt = Math.max(0, Math.round(meta.at - app.solveStartAt));
      }
      app.inputLog.push({
        key: meta && meta.key ? meta.key : '',
        move: notation,
        t: inputAt
      });
    }

    var solved = Cube.isSolved(app.cube);
    if (!solved && !app.cube.scrambled) app.cube.scrambled = true;
    if (solved) {
      var justSolved = app.cube.scrambled && !isUndo;
      app.cube.scrambled = false;
      if (justSolved) {
        if (app.timer.state === 'running') stopTimer();
        if (app.timer.state === 'stopped' && app.timer.elapsed > 0) {
          recordSolve(app.timer.elapsed, {
            scramble: app.solveScramble,
            moves: app.cubeMoves.map(function (m) { return m.notation; }),
            inputs: app.inputLog.slice()
          });
        }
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

  function performMove(token, triggerKey) {
    if (capturingMove) return;
    var m = moveToAxisSign(token);
    if (!m) return;

    if (!app.cube.scrambled && app.cubeMoves.length === 0 && Cube.isSolved(app.cube)) {
      app.cube.scrambled = true;
    }
    app.pendingMeta.push({
      key: triggerKey ? displayKey(triggerKey) : '',
      rawKey: triggerKey || '',
      at: performance.now()
    });
    var queued = app.renderer.animateTurn(m.axis, m.layer, m.sign);
    if (!queued) {
      app.pendingMeta.pop();
      return;
    }
    flashKeyHint(token);
  }

  function applyScrambleToCube(text) {
    if (!text) return;
    app.renderer.cancel();
    app.cube.cubies = Cube.createSolved().cubies;
    Cube.applyScramble(app.cube, text);
    app.cube.scrambled = !Cube.isSolved(app.cube);
    app.solveScramble = text;
    app.cubeMoves = [];
    app.inputLog = [];
    app.pendingMeta = [];
    app.solveStartAt = 0;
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
    app.solveScramble = app.scrambleText;
    app.cubeMoves = [];
    app.inputLog = [];
    app.pendingMeta = [];
    app.solveStartAt = 0;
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
    app.inputLog.pop();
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

  function formatDateTime(sec) {
    if (!sec) return '-';
    var d = new Date(sec * 1000);
    function p(n) { return n < 10 ? '0' + n : String(n); }
    return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }

  function openSolveDetail(index) {
    var rec = app.solves[index];
    if (!rec || !el.modalSolve) return;
    el.solveTitle.textContent = 'Chi tiết lần giải #' + (index + 1);
    var box = el.solveDetail;
    box.textContent = '';

    function addText(labelText, text, className) {
      var row = document.createElement('div');
      row.className = 'solve-detail-row';
      var label = document.createElement('span');
      label.className = 'solve-detail-label';
      label.textContent = labelText;
      var value = document.createElement('span');
      value.className = 'solve-detail-value' + (className ? ' ' + className : '');
      value.textContent = text;
      row.appendChild(label);
      row.appendChild(value);
      box.appendChild(row);
      return value;
    }

    var penaltyText = '';
    if (rec.penalty === 2000) penaltyText = ' (+2)';
    else if (rec.penalty === -1) penaltyText = ' (DNF)';
    addText('Thời gian', formatTime(rec.time) + penaltyText, 'solve-detail-time');
    addText('Thời điểm', rec.date ? formatDateTime(rec.date) : 'Không có', '');
    addText('Scramble', rec.scramble || 'Không có', 'solve-detail-mono');

    var movesRow = document.createElement('div');
    movesRow.className = 'solve-detail-row';
    var movesLabel = document.createElement('span');
    movesLabel.className = 'solve-detail-label';
    movesLabel.textContent = 'Các bước (' + (rec.moves ? rec.moves.length : 0) + ')';
    movesRow.appendChild(movesLabel);
    var movesBox = document.createElement('div');
    movesBox.className = 'solve-detail-moves';
    if (rec.moves && rec.moves.length) {
      rec.moves.forEach(function (mv, i) {
        var chip = document.createElement('span');
        chip.className = 'move-chip';
        chip.textContent = (i + 1) + '. ' + mv;
        movesBox.appendChild(chip);
      });
    } else {
      var none = document.createElement('span');
      none.className = 'solve-detail-empty';
      none.textContent = 'Không có dữ liệu nước đi';
      movesBox.appendChild(none);
    }
    movesRow.appendChild(movesBox);
    box.appendChild(movesRow);

    var inputsRow = document.createElement('div');
    inputsRow.className = 'solve-detail-row solve-detail-row-top';
    var inputsLabel = document.createElement('span');
    inputsLabel.className = 'solve-detail-label';
    inputsLabel.textContent = 'Input bàn phím (' + (rec.inputs ? rec.inputs.length : 0) + ')';
    inputsRow.appendChild(inputsLabel);
    var inputsBox = document.createElement('div');
    inputsBox.className = 'solve-detail-inputs';
    if (rec.inputs && rec.inputs.length) {
      var table = document.createElement('table');
      table.className = 'inputs-table';
      var head = document.createElement('thead');
      var hr = document.createElement('tr');
      ['#', 'Phím', 'Move', 'Thời điểm (ms)'].forEach(function (h) {
        var th = document.createElement('th');
        th.textContent = h;
        hr.appendChild(th);
      });
      head.appendChild(hr);
      table.appendChild(head);
      var tbody = document.createElement('tbody');
      rec.inputs.forEach(function (inp, i) {
        var tr = document.createElement('tr');
        [String(i + 1), inp.key || '—', inp.move || '—', String(inp.t) + ' ms'].forEach(function (txt) {
          var td = document.createElement('td');
          td.textContent = txt;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
      inputsBox.appendChild(table);
    } else {
      var noneInputs = document.createElement('span');
      noneInputs.className = 'solve-detail-empty';
      noneInputs.textContent = 'Không có dữ liệu phím (bản ghi cũ)';
      inputsBox.appendChild(noneInputs);
    }
    inputsRow.appendChild(inputsBox);
    box.appendChild(inputsRow);

    var jsonRow = document.createElement('div');
    jsonRow.className = 'solve-detail-row solve-detail-row-top';
    var jsonLabel = document.createElement('span');
    jsonLabel.className = 'solve-detail-label';
    jsonLabel.textContent = 'Dữ liệu kiểu csTimer.net';
    jsonRow.appendChild(jsonLabel);
    var pre = document.createElement('pre');
    pre.className = 'solve-json';
    pre.textContent = JSON.stringify(toCsTimerSolve(rec), null, 2);
    jsonRow.appendChild(pre);
    box.appendChild(jsonRow);

    el.modalSolve.hidden = false;
  }

  function closeSolveDetail() {
    if (el.modalSolve) el.modalSolve.hidden = true;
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
    if (el.modalSolve && !el.modalSolve.hidden) {
      if (e.key === 'Escape') closeSolveDetail();
      return;
    }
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
      performMove(move, e.key);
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

  if (el.btnExportJson) bindButton(el.btnExportJson, exportCsTimerJson);
  if (el.btnClearSolves) {
    bindButton(el.btnClearSolves, function () {
      if (!app.solves.length) {
        if (el.dataMsg) el.dataMsg.textContent = 'Chưa có lần giải nào để xoá.';
        return;
      }
      if (window.confirm && !window.confirm('Xoá toàn bộ ' + app.solves.length + ' lần giải đã lưu?')) return;
      app.solves = [];
      saveSolves();
      renderSession();
      if (el.dataMsg) el.dataMsg.textContent = 'Đã xoá toàn bộ lịch sử giải.';
    });
  }
  if (el.importJsonFile) {
    el.importJsonFile.addEventListener('change', function () {
      var file = el.importJsonFile.files && el.importJsonFile.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result));
          importCsTimerData(parsed);
        } catch (err) {
          if (el.dataMsg) el.dataMsg.textContent = 'Lỗi nhập JSON: ' + (err && err.message ? err.message : err);
        }
        el.importJsonFile.value = '';
      };
      reader.readAsText(file);
    });
  }
  if (el.btnCloseSolve) bindButton(el.btnCloseSolve, closeSolveDetail);
  if (el.btnDoneSolve) bindButton(el.btnDoneSolve, closeSolveDetail);
  if (el.modalSolve) {
    var solveBackdrops = el.modalSolve.querySelectorAll('[data-close]');
    for (var sb = 0; sb < solveBackdrops.length; sb++) {
      solveBackdrops[sb].addEventListener('click', closeSolveDetail);
    }
  }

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
    toCsTimerSolve: toCsTimerSolve,
    buildCsTimerExport: buildCsTimerExport,
    exportCsTimerJson: exportCsTimerJson,
    importCsTimerData: importCsTimerData,
    openSolveDetail: openSolveDetail,
    closeSolveDetail: closeSolveDetail,
    DEFAULT_KEYMAP: DEFAULT_KEYMAP,
    VIEWS: VIEWS
  };
})();
