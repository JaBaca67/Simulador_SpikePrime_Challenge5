(function () {
  'use strict';

  const { SCENARIOS, OFFICIAL_CASES, LAB_EXAMPLES, C5_EXAMPLES } = window.SimApp.Scenarios;
  const Core = window.SimApp.Core;
  const { PythonEngine } = window.SimApp.PythonEngine;
  const { PhysicsWorld } = window.SimApp.Physics;
  const { ArenaRenderer } = window.SimApp.Renderer;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const SNIPPETS = {
    move: 'motores.move(20, "cm", speed=50)\n',
    turn: 'motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)\n',
    claw: 'garra.run_for_degrees(90, speed=40)   # Cerrar / recoger\n# garra.run_for_degrees(-90, speed=40) # Abrir / entregar\n',
    sonar: 'while sonar.get_distance_cm() > 22:\n    motores.move(20, "cm", speed=50)\nprint("Obstáculo a:", sonar.get_distance_cm(), "cm")\n'
  };

  // Ayudas en API App 3 para el escenario del Challenge #5 (van dentro de async def main)
  const SNIPPETS_C5 = {
    move: '    await motor_pair.move_for_degrees(PAR, 409, 0, velocity=300)   # 200 mm\n',
    turn: '    await motor_pair.move_tank_for_degrees(PAR, 180, 250, -250)    # 90° a la derecha\n',
    claw: '    await motor.run_for_degrees(port.C, 90, 300)    # cerrar garra\n    # await motor.run_for_degrees(port.C, -90, 300) # abrir garra\n',
    sonar: '    motor_pair.move(PAR, 0, velocity=250)\n    while not force_sensor.pressed(port.F):\n        await runloop.sleep_ms(10)\n    motor_pair.stop(PAR)\n'
  };

  const ALL_PRESETS = [...C5_EXAMPLES, ...LAB_EXAMPLES, ...OFFICIAL_CASES];
  const COLOR_LABELS = {
    black: 'negro (0)', magenta: 'magenta (1)', violet: 'violeta (2)', blue: 'azul (3)', azure: 'celeste (4)',
    turquoise: 'turquesa (5)', green: 'verde (6)', yellow: 'amarillo (7)', orange: 'naranja (8)', red: 'rojo (9)', white: 'blanco (10)'
  };
  const SWATCH = {
    blue: '#1d6fd8', yellow: '#f5c400', red: '#d7262e', green: '#1f9d4c', white: '#f4f2ea', black: '#1a1a1a'
  };
  const SNAP = 0.1; // 20 mm

  const appState = {
    mode: 'laboratorio',
    scenarioId: 'cohete',
    scenario: Core.cloneScenario(SCENARIOS.cohete),
    simState: Core.createInitialState(SCENARIOS.cohete),
    programLabel: 'Misión inicial',
    stopRequested: false,
    runs: [],
    obsTool: 'mover',
    drag: null,
    isRunning: false,
    manualClawBusy: false,
    stepSession: null,
    activeLine: null,
    errorLine: null,
    editTool: 'obstacle',
    expectedText: C5_EXAMPLES[0].expected,
    manualMode: false,
    manualKeys: { up: false, down: false, left: false, right: false },
    gameMode: false,
    drawerOpen: false
  };

  const el = {
    scenarioTabs: document.querySelectorAll('.sc-tab'),
    modeOficialBtn: document.getElementById('mode-oficial-btn'),
    modeLabBtn: document.getElementById('mode-lab-btn'),
    fullscreenBtn: document.getElementById('fullscreen-btn'),
    gameHudBar: document.getElementById('game-hud-bar'),
    gameScenarioSelect: document.getElementById('game-scenario-select'),
    gameModeBtn: document.getElementById('game-mode-btn'),
    gameRunBtn: document.getElementById('game-run-btn'),
    gameStepBtn: document.getElementById('game-step-btn'),
    gameResetBtn: document.getElementById('game-reset-btn'),
    gameManualBtn: document.getElementById('game-manual-btn'),
    gameCodeBtn: document.getElementById('game-code-btn'),
    exitFullscreenBtn: document.getElementById('exit-fullscreen-btn'),
    closeDrawerBtn: document.getElementById('close-drawer-btn'),
    gameToast: document.getElementById('game-toast'),
    gameToastTitle: document.getElementById('game-toast-title'),
    gameToastDetail: document.getElementById('game-toast-detail'),
    telePos: document.getElementById('tele-pos'),
    teleEnergyText: document.getElementById('tele-energy-text'),
    teleEnergyBar: document.getElementById('tele-energy-bar'),
    teleModule: document.getElementById('tele-module'),
    teleClaw: document.getElementById('tele-claw'),
    telePhysics: document.getElementById('tele-physics'),
    canvas: document.getElementById('arena-canvas'),
    speedSelect: document.getElementById('speed-select'),
    manualToggleBtn: document.getElementById('manual-toggle-btn'),
    manualBar: document.getElementById('manual-bar'),
    manualGrabBtn: document.getElementById('manual-grab-btn'),
    manualClawToggle: document.getElementById('manual-claw-toggle'),
    mapEditorBar: document.getElementById('map-editor-bar'),
    randomMapBtn: document.getElementById('random-map-btn'),
    customEnergyInput: document.getElementById('custom-energy-input'),
    presetSelect: document.getElementById('preset-select'),
    loadPresetBtn: document.getElementById('load-preset-btn'),
    snippetBar: document.getElementById('snippet-bar'),
    loadBasicBtn: document.getElementById('load-basic-btn'),
    clearCodeBtn: document.getElementById('clear-code-btn'),
    editorGutter: document.getElementById('editor-gutter'),
    editorHighlights: document.getElementById('editor-highlights'),
    codeEditor: document.getElementById('code-editor'),
    runBtn: document.getElementById('run-btn'),
    stepBtn: document.getElementById('step-btn'),
    resetBtn: document.getElementById('reset-btn'),
    apiToggleBtn: document.getElementById('api-toggle-btn'),
    apiQuick: document.getElementById('api-quick'),
    apiReference: document.getElementById('api-reference'),
    outcomeBanner: document.getElementById('outcome-banner'),
    outcomeTitle: document.getElementById('outcome-title'),
    outcomeDetail: document.getElementById('outcome-detail'),
    expectedBox: document.getElementById('expected-box'),
    expectedText: document.getElementById('expected-text'),
    labStdoutBox: document.getElementById('lab-stdout-box'),
    labStdoutPre: document.getElementById('lab-stdout-pre'),
    logCount: document.getElementById('log-count'),
    logTbody: document.getElementById('log-tbody'),
    textMapPre: document.getElementById('text-map-pre'),
    dockTabs: document.querySelectorAll('.dock-tab'),
    dockPanels: document.querySelectorAll('.dock-panel'),
    runSuiteBtn: document.getElementById('run-suite-btn'),
    suiteList: document.getElementById('suite-list'),
    hudStrip: document.querySelector('.hud-strip:not(.sensor-strip)'),
    sensorStrip: document.getElementById('sensor-strip'),
    senPos: document.getElementById('sen-pos'),
    senTime: document.getElementById('sen-time'),
    senColor: document.getElementById('sen-color'),
    senColorSwatch: document.getElementById('sen-color-swatch'),
    senForce: document.getElementById('sen-force'),
    senDist: document.getElementById('sen-dist'),
    senOps: document.getElementById('sen-ops'),
    legendC4: document.getElementById('legend-c4'),
    legendC5: document.getElementById('legend-c5'),
    obstacleEditorBar: document.getElementById('obstacle-editor-bar'),
    obsRestoreBtn: document.getElementById('obs-restore-btn'),
    stopBtn: document.getElementById('stop-btn'),
    gameStopBtn: document.getElementById('game-stop-btn'),
    logLastCol: document.getElementById('log-last-col'),
    runsCount: document.getElementById('runs-count'),
    runsTbody: document.getElementById('runs-tbody'),
    compareBtn: document.getElementById('compare-btn'),
    exportCsvBtn: document.getElementById('export-csv-btn'),
    clearRunsBtn: document.getElementById('clear-runs-btn')
  };

  const pythonEngine = new PythonEngine();
  const physics = new PhysicsWorld(appState.scenario, appState.simState);
  const renderer = new ArenaRenderer(el.canvas);
  renderer.editor = {};

  el.codeEditor.value = C5_EXAMPLES.find((x) => x.id === 'c5_color').code;

  function blurActiveButton() {
    if (document.activeElement && document.activeElement.tagName === 'BUTTON') {
      document.activeElement.blur();
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  const PY_KEYWORDS = new Set([
    'from', 'import', 'def', 'class', 'async', 'await', 'for', 'while', 'if', 'elif', 'else',
    'return', 'in', 'not', 'and', 'or', 'True', 'False', 'None', 'raise', 'try', 'except'
  ]);
  const ROBOT_API = new Set([
    'spike', 'PrimeHub', 'MotorPair', 'Motor', 'DistanceSensor', 'ColorSensor',
    'hub', 'port', 'light_matrix', 'motion_sensor', 'motor', 'motor_pair', 'distance_sensor', 'color_sensor', 'runloop',
    'move', 'move_tank', 'move_for_degrees', 'move_tank_for_degrees', 'run_for_degrees', 'run_to_position',
    'get_distance_cm', 'get_yaw_angle', 'reset_yaw_angle', 'get_color',
    'force_sensor', 'color', 'pressed', 'force', 'distance', 'reflection', 'sleep_ms', 'until', 'run', 'stop',
    'pair', 'move_for_time', 'move_tank_for_time', 'run_for_time', 'run_to_absolute_position', 'tilt_angles',
    'ForceSensor', 'is_pressed',
    // Solo modo Rúbrica AST (enunciado del Challenge 4):
    'mover', 'recoger', 'entregar'
  ]);
  const PY_BUILTINS = new Set(['print', 'range', 'len', 'int', 'str', 'list', 'dict', 'set', 'deque']);

  function highlightPythonLine(line) {
    if (!line) return '&nbsp;';
    const tokens = [];
    const regex = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|\b(\d+(?:\.\d+)?)\b|\b([A-Za-z_]\w*)\b/gm;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push(escapeHtml(line.slice(lastIndex, match.index)));
      }
      if (match[1]) {
        tokens.push(`<span class="tok-com">${escapeHtml(match[1])}</span>`);
      } else if (match[2]) {
        tokens.push(`<span class="tok-str">${escapeHtml(match[2])}</span>`);
      } else if (match[3]) {
        tokens.push(`<span class="tok-num">${escapeHtml(match[3])}</span>`);
      } else if (match[4]) {
        const word = match[4];
        if (PY_KEYWORDS.has(word)) {
          tokens.push(`<span class="tok-kw">${escapeHtml(word)}</span>`);
        } else if (ROBOT_API.has(word)) {
          tokens.push(`<span class="tok-api">${escapeHtml(word)}</span>`);
        } else if (PY_BUILTINS.has(word)) {
          tokens.push(`<span class="tok-fn">${escapeHtml(word)}</span>`);
        } else {
          tokens.push(escapeHtml(word));
        }
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
      tokens.push(escapeHtml(line.slice(lastIndex)));
    }
    return tokens.join('');
  }

  function renderEditorOverlay() {
    const lines = el.codeEditor.value.split('\n');
    const count = Math.max(lines.length, 1);
    let gutterHtml = '';
    let hlHtml = '';

    for (let i = 0; i < count; i += 1) {
      const lineNum = i + 1;
      const isErr = appState.errorLine === lineNum;
      const isAct = !isErr && appState.activeLine === lineNum;
      const cls = isErr ? ' is-error' : isAct ? ' is-active' : '';
      gutterHtml += `<div class="gutter-line${cls}">${lineNum}</div>`;
      hlHtml += `<div class="hl-line${cls}">${highlightPythonLine(lines[i] || '')}</div>`;
    }

    el.editorGutter.innerHTML = gutterHtml;
    el.editorHighlights.innerHTML = hlHtml;
    syncEditorScroll();
  }

  function syncEditorScroll() {
    el.editorGutter.scrollTop = el.codeEditor.scrollTop;
    el.editorHighlights.scrollTop = el.codeEditor.scrollTop;
    el.editorHighlights.scrollLeft = el.codeEditor.scrollLeft;
  }

  function updateApiReference() {
    if (appState.mode === 'oficial') {
      el.snippetBar.hidden = true;
      el.gameModeBtn.textContent = 'Rúbrica AST';
      el.apiReference.innerHTML =
        '<strong>Modo Rúbrica AST:</strong> Solo llamadas directas a ' +
        '<code>mover("norte"|"sur"|"este"|"oeste")</code>, <code>recoger()</code> y <code>entregar()</code>. ' +
        'Validado con <code>ast.parse()</code> antes de mover el rover.';
    } else if (appState.scenario.challenge5) {
      el.snippetBar.hidden = false;
      el.gameModeBtn.textContent = 'Python 3 Real';
      el.apiReference.innerHTML =
        '<strong>SPIKE App 3 (principal):</strong> <code>async def main()</code> + <code>runloop.run(main())</code>, ' +
        '<code>await</code> en movimientos. Puertos: A/B motores, C garra, D ultrasónico, E color, F fuerza.<br>' +
        '<code>motor_pair.pair · move · move_tank · stop · move_for_degrees · move_for_time · move_tank_for_degrees · move_tank_for_time</code><br>' +
        '<code>motor.run_for_degrees · run_for_time · run_to_absolute_position · run · stop · relative_position</code><br>' +
        '<code>force_sensor.pressed/force</code> (dN 0–100) · <code>distance_sensor.distance</code> (mm, <b>-1</b> sin lectura válida fuera de 40–2000 mm) · ' +
        '<code>color_sensor.color</code> (constantes <code>color.GREEN</code>…) · <code>runloop.sleep_ms · until</code> · <code>light_matrix.write</code>.<br>' +
        'Límites: 200 000 líneas ejecutadas y 300 s de tiempo simulado. Cualquier otra llamada se rechaza indicando la línea.';
    } else {
      el.snippetBar.hidden = false;
      el.gameModeBtn.textContent = 'Python 3 Real';
      el.apiReference.innerHTML =
        '<strong>SPIKE Prime Clásico:</strong> <code>from spike import PrimeHub, MotorPair, Motor, DistanceSensor, ColorSensor</code> · ' +
        '<code>motores.move(20, "cm")</code>, <code>motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)</code>, <code>garra.run_for_degrees(90)</code>, <code>sonar.get_distance_cm()</code>.<br>' +
        '<strong>SPIKE App 3:</strong> <code>from hub import port, light_matrix, motion_sensor</code> + <code>import motor, motor_pair, distance_sensor, runloop</code>.';
    }
  }

  function updateTelemetry() {
    const s = appState.simState;
    el.telePos.textContent = `(${s.row}, ${s.col})`;
    el.teleEnergyText.textContent = `${s.energy} / ${s.maxEnergy}`;
    el.teleModule.textContent = s.moduleState;
    el.teleModule.dataset.state = s.moduleState;
    el.teleClaw.textContent = s.clawState;

    const segCount = Math.min(s.maxEnergy, 20);
    const activeSegs = s.maxEnergy > 0 ? Math.round((s.energy / s.maxEnergy) * segCount) : 0;
    const isLow = s.energy <= 2 && s.energy > 0;
    let segHtml = '';
    for (let i = 0; i < segCount; i += 1) {
      const cls = i < activeSegs ? (isLow ? 'energy-seg is-low' : 'energy-seg is-on') : 'energy-seg';
      segHtml += `<span class="${cls}"></span>`;
    }
    el.teleEnergyBar.innerHTML = segHtml;
  }

  const toMm = (row, col) => `${Math.round((col - 0.5) * 200)}, ${Math.round((row - 0.5) * 200)}`;

  function updateSensorPanel() {
    if (!appState.scenario.challenge5) return;
    const s = physics.sensors;
    const r = physics.rover;
    const yaw = Math.round((((r.angle * 180) / Math.PI) % 360 + 540) % 360 - 180);
    el.senPos.textContent = `${toMm(r.y, r.x)} mm · ${yaw}°`;
    el.senTime.textContent = `${((s.t || 0) / 1000).toFixed(1)} s`;
    el.senColor.textContent = COLOR_LABELS[s.color] || s.color;
    el.senColorSwatch.style.background = SWATCH[s.color] || '#888';
    const pressed = s.forceDn > 0;
    el.senForce.textContent = `${s.forceDn} dN · ${pressed ? 'presionado' : 'libre'}`;
    el.senForce.dataset.active = String(pressed);
    el.senDist.textContent = s.distMm >= 0 ? `${s.distMm} mm` : '-1 · sin eco';
    el.senDist.title = s.distMm >= 0 ? '' : 'Sin lectura válida: nada al frente entre 40 y 2000 mm';
    el.senDist.dataset.active = String(s.distMm >= 0);
    const ops = physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada').length;
    el.senOps.textContent = `${ops} / 2`;
    el.senOps.dataset.ok = String(ops >= 2);
  }

  function renderTextMap() {
    const sc = appState.scenario;
    const st = appState.simState;
    if (sc.challenge5) {
      const half = Math.round((sc.obstacleHalf ?? 0.46) * 400);
      const lines = [
        `Mesa ${sc.cols * 200} × ${sc.rows * 200} mm · origen (0, 0) arriba a la izquierda`,
        `Salida: ${toMm(sc.start[0], sc.start[1])} mm`,
        `Plataforma (verde): ${toMm(sc.pad.row, sc.pad.col)} mm · tolerancia 60 mm`,
        ...physics.comps.map((c) => `${c.label}: ${toMm(c.y, c.x)} mm · ${c.state}`),
        `Obstáculos (${half} mm de lado): ${sc.obstacles.length}`,
        ...sc.obstacles.map(([r, c], i) => `  ${i + 1}. centro ${toMm(r, c)} mm`)
      ];
      el.textMapPre.textContent = lines.join('\n');
      return;
    }
    const obsSet = new Set(sc.obstacles.map((o) => `${o[0]},${o[1]}`));
    const lines = [];

    const colHeader = ['F\\C'];
    for (let c = 1; c <= sc.cols; c += 1) colHeader.push(String(c).padStart(2, ' '));
    lines.push(colHeader.join(' '));

    for (let r = 1; r <= sc.rows; r += 1) {
      const rowCells = [String(r).padStart(2, ' ') + ' '];
      for (let c = 1; c <= sc.cols; c += 1) {
        let sym = '· ';
        if (obsSet.has(`${r},${c}`)) sym = 'X ';
        else if (r === sc.deliveryPos[0] && c === sc.deliveryPos[1]) sym = 'E ';
        if (st.moduleState === 'disponible' && r === sc.modulePos[0] && c === sc.modulePos[1]) sym = 'M ';
        if (r === st.row && c === st.col) sym = 'R ';
        rowCells.push(sym);
      }
      lines.push(rowCells.join(' '));
    }
    lines.push('');
    lines.push('R=Robot M=Módulo E=Entrega X=Obstáculo');
    el.textMapPre.textContent = lines.join('\n');
  }

  function renderLogTable() {
    const log = appState.simState.log;
    el.logCount.textContent = String(log.length);
    if (!log.length) {
      el.logTbody.innerHTML = '<tr><td colspan="5" class="empty-cell">Sin acciones ejecutadas aún.</td></tr>';
      return;
    }

    const c5 = Boolean(appState.scenario.challenge5);
    el.logLastCol.textContent = c5 ? 'Tiempo' : 'Energía';
    el.logTbody.innerHTML = log
      .map((entry) => {
        const cls = entry.ok ? '' : ' class="is-error-row"';
        const pos = c5 && entry.posMm ? `${entry.posMm[0]}, ${entry.posMm[1]} mm` : `(${entry.toPos[0]}, ${entry.toPos[1]})`;
        const last = c5 ? `${((entry.simTimeMs || 0) / 1000).toFixed(1)} s` : entry.energyAfter;
        return `<tr${cls}>
          <td class="mono">${entry.line}</td>
          <td class="mono">${escapeHtml(entry.command)}</td>
          <td>${escapeHtml(entry.reason)}</td>
          <td class="mono">${pos}</td>
          <td class="mono">${last}</td>
        </tr>`;
      })
      .join('');
  }

  function setOutcome(typeClass, title, detail) {
    el.outcomeBanner.className = `outcome-banner ${typeClass}`;
    el.outcomeTitle.textContent = title;
    el.outcomeDetail.textContent = detail;

    if (appState.expectedText) {
      el.expectedBox.hidden = false;
      el.expectedText.textContent = appState.expectedText;
    } else {
      el.expectedBox.hidden = true;
    }

    if (appState.gameMode && !appState.drawerOpen) {
      el.gameToast.hidden = false;
      el.gameToast.className = `game-toast ${typeClass}`;
      el.gameToastTitle.textContent = title;
      el.gameToastDetail.textContent = detail;
    } else {
      el.gameToast.hidden = true;
    }
  }

  function resetSimulation(clearOutcomeBanner = true) {
    appState.isRunning = false;
    appState.manualClawBusy = false;
    appState.stepSession = null;
    appState.activeLine = null;
    appState.errorLine = null;
    appState.simState = Core.createInitialState(appState.scenario);
    physics.reset(appState.scenario, appState.simState);
    updateTelemetry();
    renderLogTable();
    renderTextMap();
    renderEditorOverlay();
    el.labStdoutBox.hidden = true;
    el.labStdoutPre.textContent = '';

    updateSensorPanel();

    if (clearOutcomeBanner) {
      const sc = appState.scenario;
      setOutcome(
        'is-idle',
        'Sistema listo',
        sc.challenge5
          ? `Escenario "${sc.shortName}" · ${sc.obstacles.length} obstáculo(s) · salida en ${toMm(sc.start[0], sc.start[1])} mm. Edita los obstáculos con el mouse antes de ejecutar.`
          : `Escenario "${sc.shortName}" · Inicio (${sc.start[0]}, ${sc.start[1]}) · Energía ${sc.energy}.`
      );
    }
    setControlsDisabled(false);
    blurActiveButton();
  }

  function setControlsDisabled(running) {
    if (running && renderer.editor) {
      renderer.editor.hoverIdx = -1;
      renderer.editor.ghost = null;
      renderer.editor.tooltip = null;
    }
    el.runBtn.disabled = running;
    el.stepBtn.disabled = running;
    el.stopBtn.disabled = !running;
    el.gameStopBtn.disabled = !running;
    el.gameRunBtn.disabled = running;
    el.gameStepBtn.disabled = running;
    el.scenarioTabs.forEach((b) => { b.disabled = running; });
    el.gameScenarioSelect.disabled = running;
    el.modeOficialBtn.disabled = running;
    el.modeLabBtn.disabled = running;
    el.gameModeBtn.disabled = running;
    el.loadPresetBtn.disabled = running;
  }

  function setMode(mode) {
    if (appState.isRunning) return;
    // La Rúbrica AST del Challenge #4 solo tiene sentido en la cuadrícula oficial
    if (mode === 'oficial' && appState.scenario.challenge5) {
      appState.mode = mode;
      selectScenario('oficial');
    }
    appState.mode = mode;
    el.modeOficialBtn.classList.toggle('is-active', mode === 'oficial');
    el.modeLabBtn.classList.toggle('is-active', mode === 'laboratorio');
    updateApiReference();
    resetSimulation(true);
  }

  function selectScenario(scenarioId, { restore = false } = {}) {
    if (appState.isRunning) return;
    const keepEdits = !restore && scenarioId === appState.scenarioId && appState.scenario.challenge5;
    appState.scenarioId = scenarioId;
    if (!keepEdits) appState.scenario = Core.cloneScenario(SCENARIOS[scenarioId]);
    el.scenarioTabs.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.scenario === scenarioId);
    });
    el.gameScenarioSelect.value = scenarioId;

    const isCustom = Boolean(appState.scenario.customizable);
    el.mapEditorBar.hidden = !isCustom;
    if (isCustom) {
      el.customEnergyInput.value = appState.scenario.energy;
    }

    const c5 = Boolean(appState.scenario.challenge5);
    el.sensorStrip.hidden = !c5;
    el.hudStrip.hidden = c5;
    el.legendC5.hidden = !c5;
    el.legendC4.hidden = c5;
    el.obstacleEditorBar.hidden = !c5;
    el.manualToggleBtn.disabled = c5;
    el.gameManualBtn.disabled = c5;
    el.manualToggleBtn.title = c5 ? 'El control manual es del Challenge #4; en Cohete C#5 el robot es autónomo.' : '';
    if (c5 && appState.manualMode) toggleManualMode(false);
    if (c5 && appState.mode === 'oficial') {
      appState.mode = 'laboratorio';
      el.modeOficialBtn.classList.remove('is-active');
      el.modeLabBtn.classList.add('is-active');
    }
    el.canvas.classList.toggle('is-editable', c5);
    renderer.setBoardShape(appState.scenario.rows, appState.scenario.cols);
    updateApiReference();
    resetSimulation(true);
  }

  function switchDockTab(tabName) {
    el.dockTabs.forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.dockPanels.forEach((panel) => {
      const active = panel.id === `tab-${tabName}`;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });
  }

  function setCodeDrawerOpen(open) {
    appState.drawerOpen = open;
    document.body.classList.toggle('is-drawer-open', open);
    el.gameCodeBtn.setAttribute('aria-pressed', String(open));
    el.closeDrawerBtn.hidden = !(appState.gameMode && open);
    if (open) {
      el.gameToast.hidden = true;
      renderEditorOverlay();
    }
  }

  function enterGameMode() {
    appState.gameMode = true;
    document.body.classList.add('is-game-mode');
    el.gameHudBar.hidden = false;
    setCodeDrawerOpen(false);
    blurActiveButton();
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    requestAnimationFrame(() => renderer.resize());
  }

  function exitGameMode() {
    appState.gameMode = false;
    document.body.classList.remove('is-game-mode');
    setCodeDrawerOpen(false);
    el.gameHudBar.hidden = true;
    el.gameToast.hidden = true;
    blurActiveButton();
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    requestAnimationFrame(() => renderer.resize());
  }

  async function runMission(stepByStep = false) {
    if (appState.isRunning) return;
    if (appState.manualMode) toggleManualMode(false);
    switchDockTab('consola');

    if (stepByStep && appState.stepSession) {
      await advanceSingleStep();
      return;
    }

    resetSimulation(false);
    const code = el.codeEditor.value;

    if (appState.mode === 'oficial') {
      setControlsDisabled(true);
      const validation = await pythonEngine.validateOfficial(code);
      if (!validation.ok) {
        appState.errorLine = validation.line;
        renderEditorOverlay();
        setOutcome(
          'is-error',
          'Misión detenida por error',
          `Código rechazado en la línea ${validation.line}: ${validation.reason} No se ejecuta ninguna acción; el robot conserva el estado inicial.`
        );
        setControlsDisabled(false);
        return;
      }

      const plan = Core.runValidatedActions(appState.scenario, validation.actions);
      if (stepByStep) {
        appState.stepSession = {
          steps: plan.steps,
          index: 0,
          summaryTitle: plan.summaryTitle,
          summaryDetail: plan.summaryDetail,
          finalMissionStatus: plan.finalState.missionStatus
        };
        setControlsDisabled(false);
        await advanceSingleStep();
        return;
      }

      await playStepsSequence(plan.steps, plan.summaryTitle, plan.summaryDetail, plan.finalState.missionStatus);
      return;
    }

    setControlsDisabled(true);
    setOutcome('is-idle', 'Ejecutando Python…', 'El intérprete valida y simula el programa; después se reproduce el recorrido.');
    const labResult = await pythonEngine.runLab(code, appState.scenario);

    if (labResult.stdout && labResult.stdout.trim()) {
      el.labStdoutBox.hidden = false;
      el.labStdoutPre.textContent = labResult.stdout.trimEnd();
    }

    if (!labResult.ok) {
      appState.errorLine = labResult.line;
      renderEditorOverlay();
      setOutcome(
        'is-error',
        'Misión detenida por error',
        `Error en la línea ${labResult.line}: ${labResult.reason}`
      );
      if (appState.scenario.challenge5) {
        recordRun({ finalState: { missionStatus: 'error', errorLine: labResult.line, metrics: null } }, 'Error de sintaxis');
      }
      setControlsDisabled(false);
      return;
    }

    const finalSummary = labResult.finalState.summaryTitle
      ? { summaryTitle: labResult.finalState.summaryTitle, summaryDetail: labResult.finalState.summaryDetail }
      : Core.buildOutcomeSummary(labResult.finalState);
    appState.lastLabResult = labResult;
    if (appState.scenario.challenge5 && !stepByStep) {
      setOutcome('is-idle', 'Misión en curso', `Reproduciendo ${labResult.steps.length} acciones simuladas. Usa Detener para interrumpir.`);
    }
    if (stepByStep) {
      appState.stepSession = {
        steps: labResult.steps,
        index: 0,
        summaryTitle: finalSummary.summaryTitle,
        summaryDetail: finalSummary.summaryDetail,
        finalMissionStatus: labResult.finalState.missionStatus
      };
      setControlsDisabled(false);
      await advanceSingleStep();
      return;
    }

    await playStepsSequence(
      labResult.steps,
      finalSummary.summaryTitle,
      finalSummary.summaryDetail,
      labResult.finalState.missionStatus
    );
  }

  async function applyStepVisual(step) {
    if (!step) return;
    appState.activeLine = step.ok ? step.line : null;
    appState.errorLine = step.ok ? null : step.line;
    renderEditorOverlay();

    const speedVal = Number(el.speedSelect.value) || 1;
    await physics.animateStep(step, speedVal, reducedMotionQuery.matches);

    appState.simState.row = step.toPos[0];
    appState.simState.col = step.toPos[1];
    appState.simState.heading = step.headingAfter || appState.simState.heading;
    appState.simState.energy = step.energyAfter;
    appState.simState.moduleState = step.moduleAfter;
    appState.simState.clawState = step.clawAfter;
    if (step.ok && (step.fn === 'mover' || step.fn === 'spike_drive')) {
      appState.simState.visited.push([step.toPos[0], step.toPos[1]]);
    }
    if (!step.ok) {
      appState.simState.missionStatus = 'error';
      appState.simState.errorLine = step.line;
      appState.simState.errorDetail = step.reason;
    } else if (step.fn === 'entregar' || step.moduleAfter === 'entregado') {
      appState.simState.missionStatus = 'completada';
    }
    appState.simState.log.push(step);

    updateTelemetry();
    renderLogTable();
    renderTextMap();
  }

  function finishOutcomeBanner(summaryTitle, summaryDetail, finalMissionStatus) {
    const cls =
      finalMissionStatus === 'completada'
        ? 'is-success'
        : finalMissionStatus === 'error'
          ? 'is-error'
          : 'is-incomplete';
    setOutcome(cls, summaryTitle, summaryDetail);
  }

  async function playStepsSequence(steps, summaryTitle, summaryDetail, finalMissionStatus) {
    appState.isRunning = true;
    appState.stopRequested = false;
    physics.abortRequested = false;
    setControlsDisabled(true);

    let stopped = false;
    for (const step of steps) {
      if (appState.stopRequested) { stopped = true; break; }
      await applyStepVisual(step);
      if (appState.stopRequested) { stopped = true; break; }
    }

    const res = appState.lastLabResult;
    if (stopped) {
      const ops = physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada').length;
      setOutcome(
        'is-incomplete',
        'Ejecución detenida',
        `Detenida por el usuario a los ${((physics.sensors.t || 0) / 1000).toFixed(1)} s simulados · ` +
          `operaciones ${ops}/2. Pulsa Reiniciar para repetir con la misma configuración.`
      );
      if (res && appState.scenario.challenge5) {
        // Métricas del instante en que se detuvo (no las de la simulación completa)
        recordRun({
          finalState: {
            metrics: {
              simTimeS: Math.round((physics.sensors.t || 0) / 10) / 100,
              operations: ops,
              operationLabels: physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada')
                .map((c) => (c.id === 'seccion' ? 'Sección integrada' : 'Punta colocada')),
              contacts: null,
              alignErrors: null,
              alignMmTotal: null
            }
          }
        }, 'Detenida');
      }
    } else {
      finishOutcomeBanner(summaryTitle, summaryDetail, finalMissionStatus);
      if (res && appState.scenario.challenge5) recordRun(res);
    }
    appState.lastLabResult = null;
    appState.isRunning = false;
    appState.stopRequested = false;
    physics.abortRequested = false;
    setControlsDisabled(false);
  }

  function requestStop() {
    if (!appState.isRunning) return;
    appState.stopRequested = true;
    physics.abort();
  }

  // ---------------------------------------------------------------- registro de pruebas C#5
  function obstaclesLabel(sc) {
    if (!sc.obstacles.length) return 'ninguno';
    return sc.obstacles.map(([r, c]) => `(${toMm(r, c)})`).join(' ');
  }

  function recordRun(result, forcedOutcome) {
    const fs = result.finalState || {};
    const m = fs.metrics;
    appState.runs.push({
      n: appState.runs.length + 1,
      program: appState.programLabel || 'Editor',
      obstacles: obstaclesLabel(appState.scenario),
      timeS: m ? m.simTimeS : null,
      ops: m ? m.operations : 0,
      opLabels: m ? m.operationLabels.join(' + ') : '',
      contacts: m ? m.contacts : null,
      alignErrors: m ? m.alignErrors : null,
      alignMm: m ? m.alignMmTotal : null,
      outcome: forcedOutcome || (fs.missionStatus === 'completada' ? 'Completada'
        : fs.missionStatus === 'error' ? `Error (línea ${fs.errorLine})` : 'Incompleta')
    });
    renderRunsTable();
  }

  function renderRunsTable() {
    el.runsCount.textContent = String(appState.runs.length);
    if (!appState.runs.length) {
      el.runsTbody.innerHTML = '<tr><td colspan="9" class="empty-cell">Ejecuta una misión en el escenario Cohete C#5.</td></tr>';
      return;
    }
    const v = (x, suf = '') => (x === null || x === undefined ? '—' : `${x}${suf}`);
    el.runsTbody.innerHTML = appState.runs.map((r) => {
      const cls = r.outcome === 'Completada' ? 'is-ok' : r.outcome.startsWith('Error') ? 'is-fail' : 'is-partial';
      return `<tr>
        <td class="mono">${r.n}</td>
        <td>${escapeHtml(r.program)}</td>
        <td class="mono">${escapeHtml(r.obstacles)}</td>
        <td class="mono">${v(r.timeS, ' s')}</td>
        <td class="mono" title="${escapeHtml(r.opLabels)}">${r.ops}/2</td>
        <td class="mono">${v(r.contacts)}</td>
        <td class="mono">${v(r.alignErrors)}</td>
        <td class="mono">${v(r.alignMm, ' mm')}</td>
        <td class="${cls}">${escapeHtml(r.outcome)}</td>
      </tr>`;
    }).join('');
  }

  function exportRunsCsv() {
    const header = ['n', 'programa', 'obstaculos_mm', 'tiempo_s', 'operaciones', 'detalle_operaciones', 'contactos', 'errores_alineacion', 'desvio_total_mm', 'resultado'];
    const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const rows = appState.runs.map((r) => [r.n, r.program, r.obstacles, r.timeS, r.ops, r.opLabels, r.contacts, r.alignErrors, r.alignMm, r.outcome].map(q).join(','));
    const blob = new Blob(['﻿' + [header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pruebas_challenge5.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function fetchExampleCode(preset) {
    if (preset.code) return preset.code;
    const resp = await fetch(preset.file, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return resp.text();
  }

  // Ejecuta la versión inicial y la optimizada sobre el escenario actual (sin animación) y las registra.
  async function compareMissions() {
    if (appState.isRunning || !appState.scenario.challenge5) return;
    el.compareBtn.disabled = true;
    const prevLabel = appState.programLabel;
    try {
      for (const id of ['mision_inicial', 'mision_optimizada']) {
        const preset = C5_EXAMPLES.find((x) => x.id === id);
        const code = await fetchExampleCode(preset);
        const res = await pythonEngine.runLab(code, appState.scenario);
        appState.programLabel = `${preset.label} (comparación)`;
        if (res.ok) recordRun(res);
        else recordRun({ finalState: { missionStatus: 'error', errorLine: res.line } });
      }
      switchDockTab('pruebas5');
    } catch (err) {
      setOutcome('is-error', 'No se pudo comparar', `No se pudieron leer los archivos de ejemplos/ (${err.message}). Abre el simulador con python -m http.server.`);
    } finally {
      appState.programLabel = prevLabel;
      el.compareBtn.disabled = false;
    }
  }

  async function advanceSingleStep() {
    const sess = appState.stepSession;
    if (!sess) return;
    if (sess.index >= sess.steps.length) {
      finishOutcomeBanner(sess.summaryTitle, sess.summaryDetail, sess.finalMissionStatus);
      appState.stepSession = null;
      return;
    }

    appState.isRunning = true;
    setControlsDisabled(true);
    const step = sess.steps[sess.index];
    sess.index += 1;
    await applyStepVisual(step);
    appState.isRunning = false;
    setControlsDisabled(false);

    if (sess.index >= sess.steps.length) {
      finishOutcomeBanner(sess.summaryTitle, sess.summaryDetail, sess.finalMissionStatus);
      appState.stepSession = null;
    } else {
      setOutcome('is-idle', `Paso ${sess.index} de ${sess.steps.length}`, step.reason);
    }
  }

  async function loadPresetById(val) {
    const found = ALL_PRESETS.find((item) => item.id === val);
    if (!found || appState.isRunning) return;

    let code;
    try {
      code = await fetchExampleCode(found);
    } catch (err) {
      setOutcome('is-error', 'No se pudo cargar el ejemplo',
        `No se pudo leer ${found.file} (${err.message}). Abre el simulador con "python -m http.server 8080" en lugar de abrir el HTML directamente.`);
      return;
    }

    el.presetSelect.value = val;
    selectScenario(found.scenarioId);
    setMode(found.mode);
    el.codeEditor.value = code;
    appState.programLabel = found.label;
    appState.expectedText = found.expected || null;
    renderEditorOverlay();
    resetSimulation(true);
    switchDockTab('consola');
  }

  function renderSuiteList(resultsMap = {}) {
    el.suiteList.innerHTML = OFFICIAL_CASES.map((c) => {
      const res = resultsMap[c.id];
      const badgeCls = res ? (res.pass ? 'suite-badge is-pass' : 'suite-badge is-fail') : 'suite-badge';
      const badgeTxt = res ? (res.pass ? 'PASS' : 'FAIL') : 'PENDIENTE';
      return `<div class="suite-item">
        <div>
          <strong>${escapeHtml(c.label)}</strong>
          <div style="color:var(--text-3);font-size:0.72rem">${escapeHtml(res ? res.observed : c.expected)}</div>
        </div>
        <div class="suite-actions">
          <span class="${badgeCls}">${badgeTxt}</span>
          <button type="button" class="btn-chip suite-load-btn" data-case="${c.id}">Cargar</button>
        </div>
      </div>`;
    }).join('');

    el.suiteList.querySelectorAll('.suite-load-btn').forEach((btn) => {
      btn.addEventListener('click', () => loadPresetById(btn.dataset.case));
    });
  }

  async function runOfficialSuite() {
    el.runSuiteBtn.disabled = true;
    const results = {};
    const officialScenario = SCENARIOS.oficial;

    for (const c of OFFICIAL_CASES) {
      const val = await pythonEngine.validateOfficial(c.code);
      let pass = false;
      let observed = '';

      if (!val.ok) {
        observed = `Rechazado línea ${val.line}: ${val.reason}`;
        pass = c.id === 'codigo' && val.line === 2;
      } else {
        const out = Core.runValidatedActions(officialScenario, val.actions);
        observed = out.summaryDetail;
        if (c.id === 'exito') pass = out.summaryTitle === 'Misión completada' && out.finalState.row === 3 && out.finalState.col === 4 && out.finalState.energy === 3;
        if (c.id === 'obstaculo') pass = out.errorLine === 4 && out.finalState.row === 1 && out.finalState.col === 3 && out.finalState.energy === 6 && out.finalState.moduleState === 'a bordo';
        if (c.id === 'limite') pass = out.errorLine === 1 && out.finalState.row === 1 && out.finalState.col === 1 && out.finalState.energy === 8;
        if (c.id === 'carga') pass = out.errorLine === 6 && out.finalState.row === 3 && out.finalState.col === 4 && out.finalState.energy === 3 && out.finalState.moduleState === 'disponible';
        if (c.id === 'energia') pass = out.errorLine === 9 && out.finalState.row === 1 && out.finalState.col === 1 && out.finalState.energy === 0;
        if (c.id === 'incompleta') pass = out.summaryTitle === 'Misión incompleta' && out.finalState.row === 1 && out.finalState.col === 2 && out.finalState.energy === 7;
      }

      results[c.id] = { pass, observed };
    }

    renderSuiteList(results);
    el.runSuiteBtn.disabled = false;
  }

  function toggleManualMode(forceState) {
    if (appState.isRunning) return;
    const next = typeof forceState === 'boolean' ? forceState : !appState.manualMode;
    appState.manualMode = next;
    el.manualToggleBtn.setAttribute('aria-pressed', String(next));
    el.gameManualBtn.setAttribute('aria-pressed', String(next));
    el.manualBar.hidden = !next;
    appState.manualKeys = { up: false, down: false, left: false, right: false };
    blurActiveButton();
    if (next) {
      setOutcome('is-idle', 'Teleoperación física activa', 'Conduce con W/A/S/D o flechas. Usa Espacio para accionar la garra.');
    }
  }

  async function runManualClawStep(fn, titleOverride, bannerType) {
    if (appState.manualClawBusy || appState.isRunning) return;
    appState.manualClawBusy = true;

    const st = appState.simState;
    const sc = appState.scenario;
    const speedVal = Number(el.speedSelect.value) || 1;
    let nextModule = st.moduleState;
    let nextClaw = st.clawState;
    let ok = true;
    let reason = '';

    if (fn === 'recoger') {
      nextModule = 'a bordo';
      nextClaw = 'sujetando';
      reason = `Garra sujeta el módulo en (${st.row}, ${st.col}). Estado: a bordo.`;
    } else if (fn === 'entregar') {
      nextModule = 'entregado';
      nextClaw = 'abierta';
      st.missionStatus = 'completada';
      reason = `Módulo entregado en (${st.row}, ${st.col}). Misión completada.`;
    } else if (fn === 'abrir_garra') {
      nextClaw = 'abierta';
      reason = 'Pinzas de la garra abiertas.';
    } else if (fn === 'cerrar_garra') {
      nextClaw = st.moduleState === 'a bordo' ? 'sujetando' : 'cerrada';
      reason = st.moduleState === 'a bordo' ? 'La garra ya sujeta el módulo.' : 'Pinzas de la garra cerradas.';
    }

    const step = {
      line: 0,
      command: `${fn}()`,
      fn,
      arg: null,
      headingAfter: st.heading,
      ok,
      reason,
      fromPos: [st.row, st.col],
      toPos: [st.row, st.col],
      energyAfter: st.energy,
      moduleAfter: nextModule,
      clawAfter: nextClaw,
      collision: null
    };

    try {
      await physics.animateStep(step, speedVal, reducedMotionQuery.matches);
      st.moduleState = nextModule;
      st.clawState = nextClaw;
      st.log.push(step);
      updateTelemetry();
      renderLogTable();
      renderTextMap();
      setOutcome(bannerType || 'is-idle', titleOverride || 'Garra', reason);
    } finally {
      appState.manualClawBusy = false;
    }
  }

  async function manualClawAction() {
    if (!appState.manualMode || appState.isRunning || appState.manualClawBusy) return;
    const st = appState.simState;
    const sc = appState.scenario;

    if (st.moduleState === 'disponible' && st.row === sc.modulePos[0] && st.col === sc.modulePos[1]) {
      await runManualClawStep('recoger', 'Módulo recogido', 'is-idle');
    } else if (st.moduleState === 'a bordo' && st.row === sc.deliveryPos[0] && st.col === sc.deliveryPos[1]) {
      await runManualClawStep('entregar', 'Misión completada manualmente', 'is-success');
    } else if (st.moduleState === 'a bordo') {
      setOutcome(
        'is-incomplete',
        'Módulo a bordo',
        `Lleva el módulo hasta la zona de ensamblaje (${sc.deliveryPos[0]}, ${sc.deliveryPos[1]}) para soltarlo.`
      );
    } else {
      const fn = st.clawState === 'cerrada' ? 'abrir_garra' : 'cerrar_garra';
      await runManualClawStep(fn, 'Acción de garra', 'is-idle');
    }
  }

  function randomizeCustomScenario() {
    if (!appState.scenario.customizable || appState.isRunning) return;
    const sc = appState.scenario;
    sc.obstacles = [];
    for (let r = 1; r <= sc.rows; r += 1) {
      for (let c = 1; c <= sc.cols; c += 1) {
        const reserved =
          (r === sc.start[0] && c === sc.start[1]) ||
          (r === sc.modulePos[0] && c === sc.modulePos[1]) ||
          (r === sc.deliveryPos[0] && c === sc.deliveryPos[1]);
        if (!reserved && Math.random() < 0.24) {
          sc.obstacles.push([r, c]);
        }
      }
    }
    resetSimulation(true);
  }

  function handleCanvasClick(event) {
    if (!appState.scenario.customizable || appState.isRunning) return;
    const cell = renderer.getCellFromPointer(event.clientX, event.clientY, appState.scenario);
    if (!cell) return;
    const [r, c] = cell;
    const sc = appState.scenario;

    const isStart = sc.start[0] === r && sc.start[1] === c;
    const isMod = sc.modulePos[0] === r && sc.modulePos[1] === c;
    const isDel = sc.deliveryPos[0] === r && sc.deliveryPos[1] === c;

    if (appState.editTool === 'obstacle') {
      if (isStart || isMod || isDel) return;
      const idx = sc.obstacles.findIndex((o) => o[0] === r && o[1] === c);
      if (idx >= 0) sc.obstacles.splice(idx, 1);
      else sc.obstacles.push([r, c]);
    } else if (appState.editTool === 'start') {
      sc.obstacles = sc.obstacles.filter((o) => !(o[0] === r && o[1] === c));
      sc.start = [r, c];
    } else if (appState.editTool === 'module') {
      sc.obstacles = sc.obstacles.filter((o) => !(o[0] === r && o[1] === c));
      sc.modulePos = [r, c];
    } else if (appState.editTool === 'delivery') {
      sc.obstacles = sc.obstacles.filter((o) => !(o[0] === r && o[1] === c));
      sc.deliveryPos = [r, c];
    }

    resetSimulation(true);
  }

  // ---------------------------------------------------------------- editor de obstáculos (C#5)
  const snapTo = (v) => Math.round(v / SNAP) * SNAP;

  function obstacleIndexAt(pt) {
    const sc = appState.scenario;
    const half = sc.obstacleHalf ?? 0.46;
    for (let i = sc.obstacles.length - 1; i >= 0; i -= 1) {
      const [r, c] = sc.obstacles[i];
      if (Math.abs(pt[0] - r) <= half && Math.abs(pt[1] - c) <= half) return i;
    }
    return -1;
  }

  function clampObstacle(row, col) {
    const sc = appState.scenario;
    const half = sc.obstacleHalf ?? 0.46;
    const r = Math.min(sc.rows + 0.5 - half, Math.max(0.5 + half, snapTo(row)));
    const c = Math.min(sc.cols + 0.5 - half, Math.max(0.5 + half, snapTo(col)));
    return [Math.round(r * 100) / 100, Math.round(c * 100) / 100];
  }

  // No se permite tapar la zona de salida del robot (radio 0.45 celdas = 90 mm, incluye la garra)
  function coversStart(row, col) {
    const sc = appState.scenario;
    const half = sc.obstacleHalf ?? 0.46;
    const [sr, sx] = [sc.start[0], sc.start[1]];
    const dx = Math.max(Math.abs(sx - col) - half, 0);
    const dy = Math.max(Math.abs(sr - row) - half, 0);
    return Math.hypot(dx, dy) < 0.45;
  }

  function editorTooltip(idx) {
    if (idx < 0) return null;
    const [r, c] = appState.scenario.obstacles[idx];
    return { text: `obstáculo ${idx + 1}: ${toMm(r, c)} mm`, row: r, col: c };
  }

  function canEditObstacles() {
    return appState.scenario.challenge5 && !appState.isRunning;
  }

  function commitObstacleEdit(msg) {
    resetSimulation(true);
    if (msg) setOutcome('is-idle', 'Escenario editado', msg);
  }

  function prepareEdit() {
    if (appState.simState.log.length || physics.trail.length > 1) resetSimulation(true);
  }

  el.canvas.addEventListener('pointerdown', (e) => {
    if (!canEditObstacles() || e.button !== 0) return;
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, appState.scenario);
    if (!pt) return;
    prepareEdit();
    const sc = appState.scenario;
    const idx = obstacleIndexAt(pt);
    if (appState.obsTool === 'eliminar') {
      if (idx >= 0) {
        sc.obstacles.splice(idx, 1);
        commitObstacleEdit(`Obstáculo eliminado. Quedan ${sc.obstacles.length}.`);
      }
      return;
    }
    if (idx >= 0) {
      const [r, c] = sc.obstacles[idx];
      appState.drag = { idx, dr: pt[0] - r, dc: pt[1] - c };
      renderer.editor.dragIdx = idx;
      el.canvas.setPointerCapture(e.pointerId);
      el.canvas.classList.add('is-grabbing');
      return;
    }
    if (appState.obsTool === 'agregar') {
      const pos = clampObstacle(pt[0], pt[1]);
      if (coversStart(pos[0], pos[1])) {
        setOutcome('is-incomplete', 'Posición no válida', 'No se puede colocar un obstáculo sobre la zona de salida del robot.');
        return;
      }
      sc.obstacles.push(pos);
      commitObstacleEdit(`Obstáculo agregado en ${toMm(pos[0], pos[1])} mm. Total: ${sc.obstacles.length}.`);
    }
  });

  el.canvas.addEventListener('pointermove', (e) => {
    if (!appState.scenario.challenge5) return;
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, appState.scenario);
    const ed = renderer.editor;
    if (appState.drag && pt) {
      const pos = clampObstacle(pt[0] - appState.drag.dr, pt[1] - appState.drag.dc);
      if (!coversStart(pos[0], pos[1])) {
        appState.scenario.obstacles[appState.drag.idx] = pos;
        physics.refreshSensors();
        updateSensorPanel();
      }
      ed.tooltip = editorTooltip(appState.drag.idx);
      return;
    }
    if (!canEditObstacles() || !pt) {
      ed.hoverIdx = -1;
      ed.ghost = null;
      ed.tooltip = null;
      return;
    }
    const idx = obstacleIndexAt(pt);
    ed.hoverIdx = idx;
    ed.tooltip = editorTooltip(idx);
    ed.ghost = appState.obsTool === 'agregar' && idx < 0 ? clampObstacle(pt[0], pt[1]) : null;
    el.canvas.classList.toggle('is-grab', idx >= 0 && appState.obsTool !== 'eliminar');
    el.canvas.classList.toggle('is-delete', idx >= 0 && appState.obsTool === 'eliminar');
  });

  function endDrag() {
    if (!appState.drag) return;
    const idx = appState.drag.idx;
    appState.drag = null;
    renderer.editor.dragIdx = -1;
    el.canvas.classList.remove('is-grabbing');
    const [r, c] = appState.scenario.obstacles[idx];
    commitObstacleEdit(`Obstáculo ${idx + 1} movido a ${toMm(r, c)} mm. Ejecuta de nuevo para comparar la lectura.`);
  }
  el.canvas.addEventListener('pointerup', endDrag);
  el.canvas.addEventListener('pointercancel', endDrag);
  el.canvas.addEventListener('pointerleave', () => {
    if (!appState.drag) {
      renderer.editor.hoverIdx = -1;
      renderer.editor.ghost = null;
      renderer.editor.tooltip = null;
    }
  });
  el.canvas.addEventListener('contextmenu', (e) => {
    if (!canEditObstacles()) return;
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, appState.scenario);
    if (!pt) return;
    e.preventDefault();
    const idx = obstacleIndexAt(pt);
    if (idx >= 0) {
      prepareEdit();
      appState.scenario.obstacles.splice(idx, 1);
      commitObstacleEdit(`Obstáculo eliminado. Quedan ${appState.scenario.obstacles.length}.`);
    }
  });

  document.querySelectorAll('.obs-tool').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.obs-tool').forEach((b) => b.classList.toggle('is-active', b === btn));
      appState.obsTool = btn.dataset.obsTool;
      btn.blur();
    });
  });
  el.obsRestoreBtn.addEventListener('click', () => {
    selectScenario(appState.scenarioId, { restore: true });
    setOutcome('is-idle', 'Mapa original', 'Se restauraron los obstáculos originales del escenario.');
    el.obsRestoreBtn.blur();
  });

  el.stopBtn.addEventListener('click', () => { requestStop(); el.stopBtn.blur(); });
  el.gameStopBtn.addEventListener('click', () => { requestStop(); el.gameStopBtn.blur(); });
  el.compareBtn.addEventListener('click', compareMissions);
  el.exportCsvBtn.addEventListener('click', exportRunsCsv);
  el.clearRunsBtn.addEventListener('click', () => { appState.runs = []; renderRunsTable(); });

  // Event Wiring (blur buttons after click so Spacebar never activates focused toolbar buttons)
  el.scenarioTabs.forEach((btn) => {
    btn.addEventListener('click', () => { selectScenario(btn.dataset.scenario); btn.blur(); });
  });
  el.gameScenarioSelect.addEventListener('change', (e) => { selectScenario(e.target.value); e.target.blur(); });
  el.modeOficialBtn.addEventListener('click', () => { setMode('oficial'); el.modeOficialBtn.blur(); });
  el.modeLabBtn.addEventListener('click', () => { setMode('laboratorio'); el.modeLabBtn.blur(); });
  el.gameModeBtn.addEventListener('click', () => { setMode(appState.mode === 'laboratorio' ? 'oficial' : 'laboratorio'); el.gameModeBtn.blur(); });

  el.fullscreenBtn.addEventListener('click', enterGameMode);
  el.exitFullscreenBtn.addEventListener('click', exitGameMode);
  el.gameCodeBtn.addEventListener('click', () => { setCodeDrawerOpen(!appState.drawerOpen); el.gameCodeBtn.blur(); });
  el.closeDrawerBtn.addEventListener('click', () => setCodeDrawerOpen(false));
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && appState.gameMode) {
      exitGameMode();
    } else {
      renderer.resize();
    }
  });

  el.loadPresetBtn.addEventListener('click', () => { loadPresetById(el.presetSelect.value); el.loadPresetBtn.blur(); });
  el.runBtn.addEventListener('click', () => { runMission(false); el.runBtn.blur(); });
  el.stepBtn.addEventListener('click', () => { runMission(true); el.stepBtn.blur(); });
  el.resetBtn.addEventListener('click', () => resetSimulation(true));
  el.gameRunBtn.addEventListener('click', () => { runMission(false); el.gameRunBtn.blur(); });
  el.gameStepBtn.addEventListener('click', () => { runMission(true); el.gameStepBtn.blur(); });
  el.gameResetBtn.addEventListener('click', () => resetSimulation(true));

  el.apiToggleBtn.addEventListener('click', () => {
    const nextHidden = !el.apiQuick.hidden;
    el.apiQuick.hidden = nextHidden;
    el.apiToggleBtn.setAttribute('aria-expanded', String(!nextHidden));
  });

  el.dockTabs.forEach((btn) => {
    btn.addEventListener('click', () => switchDockTab(btn.dataset.tab));
  });
  el.runSuiteBtn.addEventListener('click', runOfficialSuite);

  el.snippetBar.querySelectorAll('[data-snip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const snip = (appState.scenario.challenge5 ? SNIPPETS_C5 : SNIPPETS)[btn.dataset.snip];
      if (!snip) return;
      const pos = el.codeEditor.selectionStart;
      const val = el.codeEditor.value;
      const prefix = pos > 0 && val[pos - 1] !== '\n' ? '\n' : '';
      el.codeEditor.value = val.slice(0, pos) + prefix + snip + val.slice(el.codeEditor.selectionEnd);
      el.codeEditor.focus();
      renderEditorOverlay();
    });
  });

  el.clearCodeBtn.addEventListener('click', () => {
    el.codeEditor.value = '';
    appState.programLabel = 'Editor';
    appState.expectedText = null;
    appState.activeLine = null;
    appState.errorLine = null;
    renderEditorOverlay();
    el.codeEditor.focus();
  });

  el.loadBasicBtn.addEventListener('click', () => {
    loadPresetById(appState.scenario.challenge5 ? 'mision_inicial' : 'lab_basica');
    el.codeEditor.focus();
  });

  el.codeEditor.addEventListener('input', () => {
    if (appState.programLabel && !appState.programLabel.endsWith('(editado)')) {
      appState.programLabel = `${appState.programLabel} (editado)`;
    }
    appState.activeLine = null;
    appState.errorLine = null;
    appState.stepSession = null;
    renderEditorOverlay();
  });
  el.codeEditor.addEventListener('scroll', syncEditorScroll);

  el.codeEditor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runMission(false);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const start = el.codeEditor.selectionStart;
      const end = el.codeEditor.selectionEnd;
      el.codeEditor.value = el.codeEditor.value.slice(0, start) + '    ' + el.codeEditor.value.slice(end);
      el.codeEditor.selectionStart = el.codeEditor.selectionEnd = start + 4;
      renderEditorOverlay();
    }
  });

  el.manualToggleBtn.addEventListener('click', () => toggleManualMode());
  el.gameManualBtn.addEventListener('click', () => toggleManualMode());
  el.manualGrabBtn.addEventListener('click', () => { manualClawAction(); el.manualGrabBtn.blur(); });
  el.manualClawToggle.addEventListener('click', async () => {
    el.manualClawToggle.blur();
    if (!appState.manualMode || appState.isRunning || appState.manualClawBusy) return;
    if (appState.simState.moduleState === 'a bordo') {
      setOutcome(
        'is-incomplete',
        'Módulo a bordo',
        `Lleva el módulo hasta (${appState.scenario.deliveryPos[0]}, ${appState.scenario.deliveryPos[1]}) para soltarlo.`
      );
      return;
    }
    const fn = appState.simState.clawState === 'cerrada' ? 'abrir_garra' : 'cerrar_garra';
    await runManualClawStep(fn, 'Acción de garra', 'is-idle');
  });

  document.querySelectorAll('.pad-btn').forEach((btn) => {
    const key = btn.dataset.key;
    const down = () => { appState.manualKeys[key] = true; btn.classList.add('is-down'); };
    const up = () => { appState.manualKeys[key] = false; btn.classList.remove('is-down'); };
    btn.addEventListener('mousedown', down);
    btn.addEventListener('mouseup', () => { up(); btn.blur(); });
    btn.addEventListener('mouseleave', up);
    btn.addEventListener('touchstart', (e) => { e.preventDefault(); down(); });
    btn.addEventListener('touchend', up);
  });

  // Capture-phase keyboard handlers so Spacebar in Manual Mode NEVER triggers focused buttons
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && appState.gameMode && document.activeElement !== el.codeEditor) {
      exitGameMode();
      return;
    }
    if (!appState.manualMode || document.activeElement === el.codeEditor) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') { e.preventDefault(); appState.manualKeys.up = true; }
    if (k === 's' || e.key === 'ArrowDown') { e.preventDefault(); appState.manualKeys.down = true; }
    if (k === 'a' || e.key === 'ArrowLeft') { e.preventDefault(); appState.manualKeys.left = true; }
    if (k === 'd' || e.key === 'ArrowRight') { e.preventDefault(); appState.manualKeys.right = true; }
    if (e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      blurActiveButton();
      if (!e.repeat) {
        manualClawAction();
      }
    }
  }, { capture: true });

  window.addEventListener('keyup', (e) => {
    if (!appState.manualMode || document.activeElement === el.codeEditor) return;
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') appState.manualKeys.up = false;
    if (k === 's' || e.key === 'ArrowDown') appState.manualKeys.down = false;
    if (k === 'a' || e.key === 'ArrowLeft') appState.manualKeys.left = false;
    if (k === 'd' || e.key === 'ArrowRight') appState.manualKeys.right = false;
    if (e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
    }
  }, { capture: true });

  el.canvas.addEventListener('click', handleCanvasClick);
  el.canvas.addEventListener('mousemove', (e) => {
    if (!appState.scenario.customizable) {
      renderer.hoverCell = null;
      return;
    }
    renderer.hoverCell = renderer.getCellFromPointer(e.clientX, e.clientY, appState.scenario);
  });
  el.canvas.addEventListener('mouseleave', () => {
    renderer.hoverCell = null;
  });

  document.querySelectorAll('.tool-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tool-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      appState.editTool = btn.dataset.tool;
      btn.blur();
    });
  });

  el.randomMapBtn.addEventListener('click', () => { randomizeCustomScenario(); el.randomMapBtn.blur(); });
  el.customEnergyInput.addEventListener('change', (e) => {
    const val = Math.max(1, Math.min(40, Number(e.target.value) || 10));
    e.target.value = val;
    appState.scenario.energy = val;
    resetSimulation(true);
  });

  window.addEventListener('resize', () => renderer.resize());

  pythonEngine.init();
  renderSuiteList();
  renderRunsTable();
  renderEditorOverlay();
  selectScenario('cohete', { restore: true });
  renderer.resize();
  // Carga la misión inicial desde ejemplos/ (si se abrió sin servidor, queda la prueba de color)
  loadPresetById('mision_inicial');

  let lastTs = performance.now();
  function frameLoop(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;

    if (appState.manualMode && !appState.isRunning) {
      physics.stepManualDrive(
        dt,
        appState.manualKeys,
        appState.simState,
        (newR, newC) => {
          if (appState.simState.energy > 0) {
            appState.simState.energy -= 1;
          }
          appState.simState.row = newR;
          appState.simState.col = newC;
          appState.simState.visited.push([newR, newC]);
          physics.visited.push([newR, newC]);
          updateTelemetry();
          renderTextMap();
        },
        (hit) => {
          const msg = hit.type === 'wall'
            ? 'Colisión física contra el límite de la estación.'
            : `Impacto físico contra obstáculo en (${hit.targetRow}, ${hit.targetCol}).`;
          setOutcome('is-error', 'Colisión detectada', msg);
        }
      );
    }

    physics.stepPhysics(dt);
    if (appState.scenario.challenge5 && (appState.isRunning || appState.drag)) updateSensorPanel();
    renderer.render(
      physics,
      appState.scenario,
      appState.simState,
      ts / 1000,
      Boolean(appState.scenario.customizable)
    );
    el.telePhysics.textContent = `${Math.round(physics.sonarCm)} cm · ${physics.rover.speed.toFixed(1)} u/s`;
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
})();
