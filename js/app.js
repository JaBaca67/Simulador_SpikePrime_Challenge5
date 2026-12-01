(function () {
  'use strict';

  // Interfaz del Challenge #5 al estilo Visual Studio Code:
  // explorador de archivos + editor Monaco + simulador + panel inferior + barra de estado.
  const { SCENARIOS, C5_EXAMPLES } = window.SimApp.Scenarios;
  const Core = window.SimApp.Core;
  const { PythonEngine } = window.SimApp.PythonEngine;
  const { PhysicsWorld } = window.SimApp.Physics;
  const { ArenaRenderer } = window.SimApp.Renderer;
  const { CodeEditor } = window.SimApp.Editor;
  const { SPIKE_API, SNIPPETS } = window.SimApp.SpikeApi;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (id) => document.getElementById(id);
  const SNAP = 0.1; // 20 mm
  const STORE_KEY = 'spike-c5-archivos-v1';

  const COLOR_LABELS = {
    black: 'negro (0)', magenta: 'magenta (1)', violet: 'violeta (2)', blue: 'azul (3)', azure: 'celeste (4)',
    turquoise: 'turquesa (5)', green: 'verde (6)', yellow: 'amarillo (7)', orange: 'naranja (8)', red: 'rojo (9)', white: 'blanco (10)'
  };
  const SWATCH = { blue: '#1d6fd8', yellow: '#f5c400', red: '#d7262e', green: '#1f9d4c', white: '#f4f2ea', black: '#1a1a1a' };

  // ---------------------------------------------------------------- archivos del explorador
  const FILE_NAMES = {
    mision_inicial: 'mision_inicial.py',
    mision_optimizada: 'mision_optimizada.py',
    c5_color: 'prueba_1_color.py',
    c5_fuerza: 'prueba_2_contacto.py',
    c5_distancia: 'prueba_3_distancia.py',
    c5_no_admitida: 'prueba_4_no_admitida.py',
    c5_ciclo: 'prueba_5_ciclo.py'
  };
  const NEW_FILE_TEMPLATE = SNIPPETS[0].body.replace('${0}', '# Escribe aquí tu programa').replace(/\$\{\d+:?([^}]*)\}/g, '$1');

  const files = new Map();
  C5_EXAMPLES.forEach((ex) => {
    files.set(ex.id, {
      id: ex.id,
      name: FILE_NAMES[ex.id] || `${ex.id}.py`,
      group: ex.id.startsWith('mision') ? 'MISIONES' : 'PRUEBAS DEL ENUNCIADO',
      label: ex.label,
      source: ex.file || null,
      code: ex.code || null,
      expected: ex.expected || null,
      dirty: false,
      user: false
    });
  });

  const S = {
    scenario: Core.cloneScenario(SCENARIOS.cohete),
    simState: null,
    openTabs: [],
    activeTab: null,
    lastFileTab: null,
    isRunning: false,
    stopRequested: false,
    stepSession: null,
    lastLabResult: null,
    runs: [],
    obsTool: 'mover',
    drag: null,
    problems: [],
    view: 'explorer',
    expectedText: null,
    builder: null,
    builderStep: 0
  };
  S.simState = Core.createInitialState(S.scenario);

  const pythonEngine = new PythonEngine();
  const physics = new PhysicsWorld(S.scenario, S.simState);
  const renderer = new ArenaRenderer($('arena-canvas'));
  renderer.editor = {};
  renderer.setBoardShape(S.scenario.rows, S.scenario.cols);

  const editor = new CodeEditor($('editor-host'), {
    onChange: (id, code) => {
      const f = files.get(id);
      if (!f) return;
      f.code = code;
      if (!f.dirty) {
        f.dirty = true;
        renderTabs();
        renderTree();
      }
      persistFiles();
      S.stepSession = null;
    },
    onCursor: (ln, col) => { $('sb-cursor').textContent = `Ln ${ln}, Col ${col}`; },
    onProblems: (list) => { S.problems = list; renderProblems(); },
    onRun: () => runMission(false)
  });

  // ---------------------------------------------------------------- utilidades
  const escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const toMm = (row, col) => `${Math.round((col - 0.5) * 200)}, ${Math.round((row - 0.5) * 200)}`;

  function persistFiles() {
    try {
      const data = {};
      files.forEach((f) => { if (f.dirty || f.user) data[f.id] = { name: f.name, code: f.code, user: f.user }; });
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    } catch (e) { /* sin almacenamiento: no pasa nada */ }
  }

  function restoreFiles() {
    try {
      const data = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      Object.entries(data).forEach(([id, d]) => {
        if (files.has(id)) {
          Object.assign(files.get(id), { code: d.code, dirty: true });
        } else if (d.user) {
          files.set(id, { id, name: d.name, group: 'MI CÓDIGO', label: d.name, code: d.code, dirty: false, user: true });
        }
      });
    } catch (e) { /* ignorar */ }
  }

  async function ensureCode(file) {
    if (file.code !== null && file.code !== undefined) return file.code;
    const resp = await fetch(file.source, { cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    file.code = await resp.text();
    return file.code;
  }

  // ---------------------------------------------------------------- terminal y resultado
  const term = [];
  function termWrite(text, cls = '') {
    term.push({ text, cls });
    if (term.length > 400) term.splice(0, term.length - 400);
    renderTerminal();
  }
  function renderTerminal() {
    const el = $('terminal');
    el.innerHTML = term.map((l) => (l.cls ? `<span class="${l.cls}">${l.html || escapeHtml(l.text)}</span>` : escapeHtml(l.text))).join('\n');
    const body = $('panel-terminal');
    body.scrollTop = body.scrollHeight;
  }
  function termCommand(fileName) {
    term.push({ text: '', cls: 't-cmd', html: `<b>spike@simulador</b> ~/challenge5 $ python ${escapeHtml(fileName)}` });
    renderTerminal();
  }

  function setOutcome(type, title, detail) {
    $('outcome-banner').className = `outcome ${type}`;
    $('outcome-title').textContent = title;
    $('outcome-detail').textContent = detail;
    $('expected-box').hidden = !S.expectedText;
    $('expected-text').textContent = S.expectedText || '';
    // Copia del resultado sobre la mesa (visible en pantalla completa)
    $('sim-outcome').className = `sim-outcome ${type}`;
    $('sim-outcome-title').textContent = title;
    $('sim-outcome-detail').textContent = detail;
  }

  // ---------------------------------------------------------------- explorador y pestañas
  const collapsedGroups = new Set();
  function renderTree() {
    const groups = ['MISIONES', 'PRUEBAS DEL ENUNCIADO', 'MI CÓDIGO'];
    const html = groups.map((g) => {
      const items = [...files.values()].filter((f) => f.group === g);
      if (!items.length && g !== 'MI CÓDIGO') return '';
      const collapsed = collapsedGroups.has(g);
      const rows = collapsed ? '' : items.map((f) => `
        <button type="button" class="tree-item${S.activeTab === f.id ? ' is-active' : ''}" data-file="${f.id}" title="${escapeHtml(f.expected || f.name)}">
          <span class="file-ico">py</span><span class="file-name">${escapeHtml(f.name)}</span>${f.dirty ? '<span class="file-dirty">●</span>' : ''}
        </button>`).join('') + (g === 'MI CÓDIGO' && !items.length && !collapsed ? '<div class="tree-desc">Crea un archivo con el botón + de arriba.</div>' : '');
      return `<button type="button" class="tree-group${collapsed ? ' is-collapsed' : ''}" data-group="${g}"><span class="chev">▾</span>${g}</button>${rows}`;
    }).join('');
    $('file-tree').innerHTML = html;
  }

  function renderTabs() {
    $('editor-tabs').innerHTML = S.openTabs.map((id) => {
      const isRobot = id === '__robot';
      const f = files.get(id);
      const name = isRobot ? 'armado_robot.3d' : f.name;
      const dirty = !isRobot && f.dirty;
      return `<div class="tab${S.activeTab === id ? ' is-active' : ''}${dirty ? ' is-dirty' : ''}" role="tab" data-tab="${id}" title="${escapeHtml(name)}">
        <span class="file-ico">${isRobot ? '3D' : 'py'}</span>${escapeHtml(name)}
        <span class="tab-close" data-close="${id}" title="Cerrar"><span>×</span></span>
      </div>`;
    }).join('');
    const active = S.activeTab;
    const crumbs = active === '__robot'
      ? ['robot', 'armado_robot.3d']
      : active ? [files.get(active).group === 'MI CÓDIGO' ? 'mi_codigo' : (files.get(active).source ? 'ejemplos' : 'pruebas'), files.get(active).name] : [];
    $('breadcrumbs').innerHTML = crumbs.map((c) => `<span>${escapeHtml(c)}</span>`).join('<span class="sep">›</span>');
    const activeEl = $('editor-tabs').querySelector('.tab.is-active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    updateTabsScroll();
  }

  async function openFile(id) {
    const f = files.get(id);
    if (!f) return;
    let code;
    try {
      code = await ensureCode(f);
    } catch (err) {
      setOutcome('is-error', 'No se pudo abrir el archivo',
        `No se pudo leer ${f.source} (${err.message}). Abre el simulador con "python -m http.server 8080" en lugar de abrir el HTML directamente.`);
      return;
    }
    if (!S.openTabs.includes(id)) S.openTabs.push(id);
    S.activeTab = id;
    S.lastFileTab = id;
    S.expectedText = f.expected;
    $('editor-host').hidden = false;
    $('builder-host').hidden = true;
    if (S.builder) S.builder.stop();
    editor.openFile(id, code);
    renderTabs();
    renderTree();
    if (!S.isRunning) setOutcome('is-idle', f.label || f.name, f.expected ? 'Pulsa Ejecutar (Ctrl+Enter) para correrlo en el simulador.' : 'Archivo listo.');
  }

  function closeTab(id) {
    const idx = S.openTabs.indexOf(id);
    if (idx < 0) return;
    S.openTabs.splice(idx, 1);
    if (id === '__robot' && S.builder) S.builder.stop();
    if (S.activeTab === id) {
      const next = S.openTabs[Math.min(idx, S.openTabs.length - 1)];
      if (next === '__robot') openRobotTab();
      else if (next) openFile(next);
      else {
        S.activeTab = null;
        renderTabs();
        renderTree();
      }
    } else {
      renderTabs();
    }
  }

  function newFile() {
    let n = 1;
    while (files.has(`mi_programa_${n}`)) n += 1;
    const id = `mi_programa_${n}`;
    files.set(id, { id, name: `${id}.py`, group: 'MI CÓDIGO', label: `${id}.py`, code: NEW_FILE_TEMPLATE, dirty: false, user: true });
    collapsedGroups.delete('MI CÓDIGO');
    persistFiles();
    renderTree();
    openFile(id);
  }

  // ---------------------------------------------------------------- vistas de la barra lateral
  function setView(view) {
    const wb = $('workbench');
    if (S.view === view && !wb.classList.contains('is-side-collapsed')) {
      wb.classList.add('is-side-collapsed');
    } else {
      wb.classList.remove('is-side-collapsed');
    }
    S.view = view;
    document.querySelectorAll('.act-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view && !wb.classList.contains('is-side-collapsed')));
    document.querySelectorAll('.side-view').forEach((v) => {
      const on = v.id === `view-${view}`;
      v.hidden = !on;
      v.classList.toggle('is-active', on);
    });
    if (view === 'robot') openRobotTab();
    if (view === 'scenario') renderScenarioView();
    if (view === 'reference') renderReference();
    requestAnimationFrame(() => { renderer.resize(); editor.layout(); });
  }

  function renderScenarioView() {
    const sc = S.scenario;
    $('obstacle-list').innerHTML = sc.obstacles.length
      ? sc.obstacles.map(([r, c], i) => `<li><span class="obs-num">${i + 1}</span>${toMm(r, c)} mm
          <button type="button" class="icon-btn obs-del" data-del="${i}" title="Eliminar obstáculo ${i + 1}" aria-label="Eliminar obstáculo ${i + 1}">×</button></li>`).join('')
      : '<li class="empty">Sin obstáculos: el ultrasónico leerá -1 hacia la plataforma.</li>';
    $('scenario-items').innerHTML = [
      ['Salida (azul)', toMm(sc.start[0], sc.start[1])],
      ['Plataforma (verde)', toMm(sc.pad.row, sc.pad.col)],
      ...sc.components.map((c) => [`${c.label[0].toUpperCase()}${c.label.slice(1)}`, toMm(c.row, c.col)]),
      ['Tolerancia de ensamblaje', '60 mm']
    ].map(([k, v]) => `<li><span>${escapeHtml(k)}</span><span>${v}${v.includes(',') ? ' mm' : ''}</span></li>`).join('');
    $('sb-scenario').textContent = `Cohete C#5 · ${sc.obstacles.length} obstáculo${sc.obstacles.length === 1 ? '' : 's'}`;
  }

  function renderReference() {
    const q = $('ref-search').value.trim().toLowerCase();
    const parts = [];
    const match = (...xs) => !q || xs.some((x) => (x || '').toLowerCase().includes(q));
    Object.entries(SPIKE_API).forEach(([mod, spec]) => {
      const items = Object.entries(spec.members).filter(([name, m]) => match(mod, name, m.doc, m.sig));
      if (!items.length) return;
      parts.push(`<div class="ref-mod">${mod}</div><p class="ref-mod-doc">${escapeHtml(spec.doc)}</p>`);
      items.forEach(([name, m]) => {
        const label = m.sig ? m.sig.replace(/^await /, '') : name;
        parts.push(`<button type="button" class="ref-item" data-mod="${mod}" data-name="${name}">
          <code>${m.awaitable ? '<span class="ref-await">await </span>' : ''}${mod}.${escapeHtml(label)}</code>
          <span class="ref-doc">${escapeHtml(m.doc)}</span></button>`);
      });
    });
    const snips = SNIPPETS.filter((s) => match(s.label, s.doc));
    if (snips.length) {
      parts.push('<div class="ref-mod">fragmentos</div><p class="ref-mod-doc">Bloques listos para aprender patrones comunes.</p>');
      snips.forEach((s) => parts.push(`<button type="button" class="ref-item" data-snippet="${escapeHtml(s.label)}"><code>${escapeHtml(s.label)}</code><span class="ref-doc">${escapeHtml(s.doc)}</span></button>`));
    }
    $('ref-list').innerHTML = parts.join('') || '<p class="side-text">Sin resultados.</p>';
  }

  // ---------------------------------------------------------------- visor 3D de armado
  async function openRobotTab() {
    if (!S.openTabs.includes('__robot')) S.openTabs.push('__robot');
    S.activeTab = '__robot';
    $('editor-host').hidden = true;
    $('builder-host').hidden = false;
    renderTabs();
    renderTree();
    try {
      const mod = await import('./robot-builder.js');
      if (!S.builder) {
        renderBuildSteps(mod.BUILD_STEPS);
        S.builder = new mod.RobotBuilder($('builder-canvas'), {
          onStep: (i, step) => {
            S.builderStep = i;
            $('builder-step').textContent = `Paso ${i + 1} de ${mod.BUILD_STEPS.length}${step.port ? ` · puerto ${step.port}` : ''}`;
            $('builder-title').textContent = step.title;
            $('builder-text').textContent = step.text;
            $('builder-code').hidden = !step.code;
            $('builder-code').textContent = step.code || '';
            $('builder-prev').disabled = i === 0;
            $('builder-next').disabled = i === mod.BUILD_STEPS.length - 1;
            document.querySelectorAll('#build-steps li').forEach((li, k) => {
              li.classList.toggle('is-active', k === i);
              li.classList.toggle('is-done', k < i);
            });
          }
        });
      } else {
        S.builder.resize();
        S.builder.start();
      }
    } catch (err) {
      $('builder-title').textContent = 'No se pudo cargar el visor 3D';
      $('builder-text').textContent = `Se necesita internet para descargar three.js (${err.message}). Puedes usar las instrucciones oficiales de LEGO Education.`;
    }
  }

  function renderBuildSteps(steps) {
    $('build-steps').innerHTML = steps.map((s, i) => `<li data-step="${i}">${escapeHtml(s.title)}${s.port ? ` <b class="port-tag">${s.port}</b>` : ''}</li>`).join('');
  }

  // ---------------------------------------------------------------- problemas
  function renderProblems() {
    const list = S.problems;
    const errors = list.filter((p) => p.severity === 'error').length;
    const warns = list.filter((p) => p.severity === 'warning').length;
    $('problems-count').textContent = String(list.length);
    $('sb-problems').innerHTML = `⊗ ${errors} &nbsp;⚠ ${warns}`;
    const icons = { error: '⊗', warning: '⚠', info: 'ⓘ' };
    $('problems-list').innerHTML = list.length
      ? list.map((p) => `<li class="p-${p.severity}" data-line="${p.line}"><span class="p-ico">${icons[p.severity]}</span>
          <span>${escapeHtml(p.message)}</span><span class="p-src">${escapeHtml(p.source || '')} [Ln ${p.line}]</span></li>`).join('')
      : '<li class="empty">No hay problemas en el archivo abierto.</li>';
  }

  // ---------------------------------------------------------------- panel inferior
  function switchPanel(name) {
    const work = $('work');
    work.classList.remove('is-panel-collapsed');
    document.querySelectorAll('.panel-tab').forEach((b) => b.classList.toggle('is-active', b.dataset.panel === name));
    document.querySelectorAll('.panel-body').forEach((p) => {
      const on = p.id === `panel-${name}`;
      p.hidden = !on;
      p.classList.toggle('is-active', on);
    });
    requestAnimationFrame(() => { renderer.resize(); editor.layout(); });
  }

  // ---------------------------------------------------------------- telemetría
  function updateSensorPanel() {
    const s = physics.sensors;
    const r = physics.rover;
    const yaw = Math.round((((r.angle * 180) / Math.PI) % 360 + 540) % 360 - 180);
    $('sen-pos').textContent = `${toMm(r.y, r.x)} mm · ${yaw}°`;
    const t = `${((s.t || 0) / 1000).toFixed(1)} s`;
    $('sen-time').textContent = t;
    $('sb-time').textContent = `⏱ ${t}`;
    $('sen-color').textContent = COLOR_LABELS[s.color] || s.color;
    $('sen-color-swatch').style.background = SWATCH[s.color] || '#888';
    const pressed = s.forceDn > 0;
    $('sen-force').textContent = `${s.forceDn} dN · ${pressed ? 'presionado' : 'libre'}`;
    $('sen-force').dataset.active = String(pressed);
    $('sen-dist').textContent = s.distMm >= 0 ? `${s.distMm} mm` : '-1 · sin eco';
    $('sen-dist').title = s.distMm >= 0 ? '' : 'Sin lectura válida: nada al frente entre 40 y 2000 mm';
    $('sen-dist').dataset.active = String(s.distMm >= 0);
    const ops = physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada').length;
    $('sen-ops').textContent = `${ops} / 2`;
    $('sen-ops').dataset.ok = String(ops >= 2);
  }

  function renderLogTable() {
    const log = S.simState.log;
    $('log-count').textContent = String(log.length);
    $('log-tbody').innerHTML = log.length
      ? log.map((e) => {
        const cls = !e.ok ? ' class="is-error-row"' : e.contact ? ' class="is-contact-row"' : '';
        const pos = e.posMm ? `${e.posMm[0]}, ${e.posMm[1]} mm` : `(${e.toPos[0]}, ${e.toPos[1]})`;
        return `<tr${cls} data-line="${e.line}"><td class="mono">${e.line}</td><td class="mono">${escapeHtml(e.command)}</td>
          <td>${escapeHtml(e.reason)}</td><td class="mono">${pos}</td><td class="mono">${((e.simTimeMs || 0) / 1000).toFixed(1)} s</td></tr>`;
      }).join('')
      : '<tr><td colspan="5" class="empty-cell">Sin acciones ejecutadas aún.</td></tr>';
  }

  // ---------------------------------------------------------------- simulación
  function resetSimulation(clearBanner = true) {
    S.isRunning = false;
    S.stepSession = null;
    S.simState = Core.createInitialState(S.scenario);
    physics.reset(S.scenario, S.simState);
    editor.setActiveLine(null);
    editor.setReadOnly(false);
    $('exec-bar').hidden = true;
    requestAnimationFrame(() => editor.layout());
    renderLogTable();
    renderScenarioView();
    updateSensorPanel();
    if (clearBanner) {
      setOutcome('is-idle', 'Sistema listo',
        `${S.scenario.obstacles.length} obstáculo(s) en la mesa · el robot está en la salida (${toMm(S.scenario.start[0], S.scenario.start[1])} mm).`);
    }
    setControlsDisabled(false);
  }

  function setControlsDisabled(running) {
    if (running && renderer.editor) {
      renderer.editor.hoverIdx = -1;
      renderer.editor.ghost = null;
      renderer.editor.tooltip = null;
    }
    $('run-btn').disabled = running;
    $('step-btn').disabled = running;
    $('stop-btn').disabled = !running;
    $('compare-btn').disabled = running;
    $('arena-canvas').classList.toggle('is-editable', !running);
  }

  function currentFile() {
    const id = S.activeTab === '__robot' ? S.lastFileTab : S.activeTab;
    return id ? files.get(id) : null;
  }

  async function runMission(stepByStep = false) {
    if (S.player) {
      if (stepByStep) stepPlayer(); else continuePlayer();
      return;
    }
    if (S.isRunning) return;
    const file = currentFile();
    if (!file) {
      setOutcome('is-incomplete', 'No hay archivo abierto', 'Abre un archivo del explorador antes de ejecutar.');
      return;
    }
    if (S.activeTab === '__robot') await openFile(file.id);
    S.runFileId = file.id;
    if (stepByStep && S.stepSession) {
      await advanceSingleStep();
      return;
    }
    switchPanel('terminal');
    resetSimulation(false);
    editor.setErrorLine(null);
    const code = editor.getValue();
    S.programLabel = file.name;

    setControlsDisabled(true);
    termCommand(file.name);
    setOutcome('is-running', 'Ejecutando Python…', 'El intérprete valida y simula el programa; después se reproduce el recorrido.');
    const res = await pythonEngine.runLab(code, S.scenario);

    const useTrace = res.ok && Array.isArray(res.lineTrace) && res.lineTrace.length > 0;
    if (!useTrace && res.stdout && res.stdout.trim()) res.stdout.trimEnd().split('\n').forEach((l) => termWrite(l));

    if (!res.ok) {
      editor.setErrorLine(res.line, res.reason);
      termWrite(`  Archivo "${file.name}", línea ${res.line}`, 't-err');
      termWrite(`${res.reason}`, 't-err');
      setOutcome('is-error', 'Misión detenida por error', `Error en la línea ${res.line}: ${res.reason}`);
      recordRun({ finalState: { missionStatus: 'error', errorLine: res.line } });
      setControlsDisabled(false);
      return;
    }

    const fs = res.finalState;
    S.lastLabResult = res;
    const summary = fs.summaryTitle
      ? { title: fs.summaryTitle, detail: fs.summaryDetail }
      : (() => { const b = Core.buildOutcomeSummary(fs); return { title: b.summaryTitle, detail: b.summaryDetail }; })();

    if (useTrace) {
      setOutcome('is-running', stepByStep ? 'Paso a paso' : 'Misión en curso',
        stepByStep
          ? 'Pulsa Paso para avanzar a la siguiente línea; Ejecutar continúa sin pausas.'
          : `Siguiendo ${res.lineTrace.length} líneas ejecutadas y ${res.steps.length} acciones. Usa Detener para interrumpir.`);
      await startPlayer(res, summary, fs.missionStatus, stepByStep);
      return;
    }

    if (stepByStep) {
      S.stepSession = { steps: res.steps, index: 0, summary, status: fs.missionStatus, result: res };
      setControlsDisabled(false);
      await advanceSingleStep();
      return;
    }
    setOutcome('is-running', 'Misión en curso', `Reproduciendo ${res.steps.length} acciones simuladas. Usa Detener para interrumpir.`);
    await playStepsSequence(res.steps, summary, fs.missionStatus);
  }

  async function applyStepVisual(step) {
    if (!step) return;
    if (step.ok) editor.setActiveLine(step.line);
    else editor.setErrorLine(step.line, step.reason);
    const speed = Number($('speed-select').value) || 1;
    await physics.animateStep(step, speed, reducedMotionQuery.matches);
    S.simState.log.push(step);
    renderLogTable();
    updateSensorPanel();
  }

  function finishRun(summary, status) {
    const res = S.lastLabResult;
    const fs = res.finalState;
    const cls = status === 'completada' ? 'is-success' : status === 'error' ? 'is-error' : 'is-incomplete';
    setOutcome(cls, summary.title, summary.detail);
    if (status === 'error') {
      editor.setErrorLine(fs.errorLine, fs.errorDetail);
      termWrite(`  Archivo "${S.programLabel}", línea ${fs.errorLine}`, 't-err');
      termWrite(fs.errorDetail, 't-err');
    } else {
      editor.setActiveLine(null);
    }
    const m = fs.metrics;
    if (m) {
      termWrite(`${status === 'completada' ? '✔' : '•'} ${summary.title}: ${m.operations}/2 operaciones · ${m.simTimeS} s simulados · ` +
        `${m.contacts} contactos · ${m.alignErrors} errores de alineación · desvío ${m.alignMmTotal} mm`, status === 'completada' ? 't-ok' : status === 'error' ? 't-err' : 't-warn');
    }
    recordRun(res);
  }

  async function playStepsSequence(steps, summary, status) {
    S.isRunning = true;
    S.stopRequested = false;
    physics.abortRequested = false;
    setControlsDisabled(true);
    let stopped = false;
    for (const step of steps) {
      if (S.stopRequested) { stopped = true; break; }
      await applyStepVisual(step);
      if (S.stopRequested) { stopped = true; break; }
    }
    concludeRun(stopped, summary, status);
  }

  function concludeRun(stopped, summary, status) {
    if (stopped) {
      const done = physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada');
      const t = Math.round((physics.sensors.t || 0) / 10) / 100;
      setOutcome('is-incomplete', 'Ejecución detenida', `Detenida por el usuario a los ${t.toFixed(1)} s simulados · operaciones ${done.length}/2. Pulsa Reiniciar para repetir con la misma configuración.`);
      termWrite(`^C Ejecución detenida por el usuario (${t.toFixed(1)} s)`, 't-warn');
      editor.setActiveLine(null);
      recordRun({
        finalState: {
          metrics: {
            simTimeS: t, operations: done.length,
            operationLabels: done.map((c) => (c.id === 'seccion' ? 'Sección integrada' : 'Punta colocada')),
            contacts: null, alignErrors: null, alignMmTotal: null
          }
        }
      }, 'Detenida');
    } else {
      finishRun(summary, status);
    }
    S.lastLabResult = null;
    S.isRunning = false;
    S.stopRequested = false;
    physics.abortRequested = false;
    setControlsDisabled(false);
  }

  async function advanceSingleStep() {
    const sess = S.stepSession;
    if (!sess) return;
    S.isRunning = true;
    setControlsDisabled(true);
    $('stop-btn').disabled = true;
    const step = sess.steps[sess.index];
    sess.index += 1;
    await applyStepVisual(step);
    S.isRunning = false;
    setControlsDisabled(false);
    if (sess.index >= sess.steps.length) {
      S.lastLabResult = sess.result;
      finishRun(sess.summary, sess.status);
      S.lastLabResult = null;
      S.stepSession = null;
    } else {
      setOutcome('is-running', `Paso ${sess.index} de ${sess.steps.length}`, step.reason);
    }
  }

  function requestStop() {
    if (S.player) { S.player.stopped = true; return; }
    if (!S.isRunning) return;
    S.stopRequested = true;
    physics.abort();
  }

  // ---------------------------------------------------------------- seguimiento línea a línea
  // El intérprete registra cada línea ejecutada con su tiempo simulado, la función activa y las variables.
  // El reproductor avanza un reloj simulado: mueve el robot con ese reloj y resalta la línea que corresponde.
  // Las líneas que no consumen tiempo (asignaciones, if, print…) se sostienen un instante para poder leerlas.
  const DWELL_MS = 340;
  let followLines = true;
  try { followLines = localStorage.getItem('spike-c5-follow') !== '0'; } catch (e) { /* sin almacenamiento */ }

  function expandTrace(raw) {
    const out = [];
    let stack = 'módulo';
    let vars = {};
    let globals = {};
    for (const [line, t, s, v] of raw) {
      if (s) stack = s;
      if (v) {
        vars = v;
        if (stack === 'módulo') globals = v;
      }
      out.push({ line, t, stack, vars: stack === 'módulo' ? globals : vars, globals: stack === 'módulo' ? null : globals });
    }
    return out;
  }

  // Una línea es "repetida" si acaba de ejecutarse (ciclos de sondeo de sensores): no se detiene en ella.
  function isRepeat(entries, i) {
    const e = entries[i];
    for (let j = i - 1; j >= Math.max(0, i - 8); j -= 1) {
      if (entries[j].line === e.line && e.t - entries[j].t < 500) return true;
    }
    return false;
  }

  function currentSpeed() {
    return Number($('speed-select').value) || 1;
  }

  function startPlayer(res, summary, status, stepMode) {
    physics.loadTimeline(res.steps);
    const entries = expandTrace(res.lineTrace || []);
    const lastFrameT = physics.timeline ? physics.timeline[physics.timeline.length - 1].t : 0;
    const P = {
      res, summary, status, entries,
      steps: res.steps || [],
      stepPtr: 0,
      idx: -1,
      shownIdx: -2,
      playT: 0,
      endT: Math.max(res.endTimeMs || 0, lastFrameT),
      dwell: 0,
      stepMode,
      holding: false,
      stepFrom: -1,
      stopped: false,
      done: false,
      finished: false,
      fileId: S.runFileId,
      lines: editor.getValue().split('\n'),
      printEvents: res.printEvents || [],
      printPtr: 0,
      pending: '',
      truncated: res.lineTraceTruncated
    };
    S.player = P;
    S.isRunning = true;
    editor.setReadOnly(true);
    $('exec-bar').hidden = false;
    $('exec-state').textContent = stepMode ? '⏸ PASO A PASO' : '▶ EJECUTANDO';
    $('exec-state').className = 'exec-badge is-running';
    updatePlayerControls();
    requestAnimationFrame(() => editor.layout());
    return new Promise((resolve) => { P.resolve = resolve; });
  }

  function updatePlayerControls() {
    const P = S.player;
    if (!P) return;
    $('run-btn').disabled = !P.stepMode;
    $('step-btn').disabled = !P.stepMode;
    $('stop-btn').disabled = false;
    $('compare-btn').disabled = true;
    $('arena-canvas').classList.remove('is-editable');
  }

  function stepPlayer() {
    const P = S.player;
    if (!P || !P.stepMode) return;
    P.holding = false;
    P.stepFrom = P.idx;
  }

  function continuePlayer() {
    const P = S.player;
    if (!P) return;
    P.stepMode = false;
    P.holding = false;
    $('exec-state').textContent = '▶ EJECUTANDO';
    updatePlayerControls();
  }

  function tickPlayer(dtReal) {
    const P = S.player;
    if (!P || P.finished) return;
    if (P.stopped) { finishPlayer(true); return; }
    const speed = currentSpeed();
    if (!P.stepMode && (speed >= 99 || reducedMotionQuery.matches)) {
      P.idx = P.entries.length - 1;
      P.playT = P.endT;
      P.done = true;
    }
    if (!P.done && !P.holding) {
      let budget = Math.min(dtReal, 0.1) * 1000; // ms reales disponibles en este cuadro
      let hops = 0;
      while (budget > 0.01 && hops < 400) {
        if (P.dwell > 0) {
          const use = Math.min(P.dwell, budget);
          P.dwell -= use;
          budget -= use;
          continue;
        }
        const next = P.entries[P.idx + 1];
        if (next && next.t <= P.playT) {
          P.idx += 1;
          hops += 1;
          const notable = !isRepeat(P.entries, P.idx);
          if (P.stepMode && P.idx > P.stepFrom && notable) { P.holding = true; break; }
          const after = P.entries[P.idx + 1];
          if (!P.stepMode && followLines && notable && (!after || after.t === next.t)) P.dwell = DWELL_MS / speed;
          continue;
        }
        if (!next && P.playT >= P.endT) { P.done = true; break; }
        const target = next ? next.t : P.endT;
        const reach = Math.min(target, P.playT + budget * speed);
        budget -= (reach - P.playT) / speed;
        P.playT = reach;
      }
    }
    renderPlayer();
    if (P.done && P.dwell <= 0) finishPlayer(false);
  }

  function inlineValues(P, e) {
    const src = P.lines[e.line - 1] || '';
    const code = src.replace(/#.*$/, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '');
    const names = [...new Set(code.match(/[A-Za-z_]\w*/g) || [])];
    const pool = { ...(e.globals || {}), ...e.vars };
    const parts = names.filter((n) => Object.prototype.hasOwnProperty.call(pool, n)).slice(0, 4).map((n) => `${n} = ${pool[n]}`);
    return parts.length ? parts.join(', ') : '';
  }

  function renderVars(P, e) {
    const prev = P.idx > 0 ? P.entries[P.idx - 1] : null;
    const chip = (k, v, changed, dim) => `<span class="var-chip${changed ? ' is-changed' : ''}${dim ? ' is-global' : ''}"><b>${escapeHtml(k)}</b> = ${escapeHtml(v)}</span>`;
    const locals = Object.entries(e.vars || {});
    const globals = Object.entries(e.globals || {});
    const prevVars = prev && prev.stack === e.stack ? prev.vars : null;
    let html = '';
    if (e.globals) {
      html += `<span class="var-scope">${escapeHtml(e.stack.split(' › ').pop())}</span>`;
      html += locals.length ? locals.map(([k, v]) => chip(k, v, prevVars && prevVars[k] !== v, false)).join('') : '<span class="var-empty">sin variables locales</span>';
      if (globals.length) html += `<span class="var-scope">globales</span>${globals.map(([k, v]) => chip(k, v, false, true)).join('')}`;
    } else {
      html += '<span class="var-scope">módulo</span>';
      html += locals.length ? locals.map(([k, v]) => chip(k, v, prevVars && prevVars[k] !== v, false)).join('') : '<span class="var-empty">sin variables aún</span>';
    }
    $('exec-vars').innerHTML = html;
  }

  function renderPlayer() {
    const P = S.player;
    physics.applyTime(P.playT);
    let logChanged = false;
    while (P.stepPtr < P.steps.length) {
      const st = P.steps[P.stepPtr];
      const fr = st.frames || [];
      const endT = fr.length && typeof fr[fr.length - 1].t === 'number' ? fr[fr.length - 1].t : 0;
      if (endT > P.playT && !P.done) break;
      P.stepPtr += 1;
      S.simState.log.push(st);
      physics.stepEffects(st);
      logChanged = true;
    }
    if (logChanged) renderLogTable();
    flushPrints(P, P.done ? Infinity : P.idx);
    $('exec-meta').textContent = `t = ${(P.playT / 1000).toFixed(2)} s`;
    if (P.idx === P.shownIdx) return;
    P.shownIdx = P.idx;
    const e = P.entries[P.idx];
    if (!e) return;
    const trail = [];
    for (let j = P.idx - 1; j >= 0 && trail.length < 2; j -= 1) {
      const ln = P.entries[j].line;
      if (ln !== e.line && !trail.includes(ln)) trail.push(ln);
    }
    // "main@69 › girar_izquierda": la línea 69 de main es la que llamó a la función actual
    const frames = e.stack.split(' › ').map((s) => {
      const [name, ln] = s.split('@');
      return { name, line: ln ? Number(ln) : null };
    });
    const callers = frames.filter((f) => f.line).map((f) => f.line);
    if (S.activeTab === P.fileId) editor.setActiveLine(e.line, { trail, callers, inline: inlineValues(P, e) });
    $('exec-where').innerHTML = frames.map((f, i) => (i === frames.length - 1
      ? `<b>${escapeHtml(f.name)}</b> · línea ${e.line}`
      : `<span class="exec-caller">${escapeHtml(f.name)} <i>lín. ${f.line}</i></span>`)).join(' <span class="exec-sep">›</span> ');
    $('exec-count').textContent = `paso ${P.idx + 1} de ${P.entries.length}${P.truncated ? '+' : ''}`;
    $('exec-code').textContent = (P.lines[e.line - 1] || '').trim();
    renderVars(P, e);
  }

  // Escribe en la terminal los print cuya línea ya se ejecutó en la reproducción.
  function flushPrints(P, uptoIdx) {
    while (P.printPtr < P.printEvents.length && P.printEvents[P.printPtr][0] <= uptoIdx) {
      P.pending += P.printEvents[P.printPtr][1];
      P.printPtr += 1;
    }
    const parts = P.pending.split('\n');
    P.pending = parts.pop();
    parts.forEach((l) => termWrite(l));
    if (uptoIdx === Infinity && P.pending) { termWrite(P.pending); P.pending = ''; }
  }

  function finishPlayer(stopped) {
    const P = S.player;
    if (!P || P.finished) return;
    P.finished = true;
    if (!stopped) {
      P.done = true;
      P.playT = P.endT;
      renderPlayer();
    }
    S.player = null;
    editor.setReadOnly(false);
    $('exec-state').textContent = stopped ? '■ DETENIDO' : (P.status === 'error' ? '● ERROR' : '✔ FINALIZADO');
    $('exec-state').className = `exec-badge ${stopped ? 'is-stopped' : P.status === 'error' ? 'is-error' : 'is-done'}`;
    if (stopped) {
      S.stopRequested = true;
    }
    S.lastLabResult = P.res;
    concludeRun(stopped, P.summary, P.status);
    P.resolve();
  }

  function setFollowLines(on) {
    followLines = on;
    try { localStorage.setItem('spike-c5-follow', on ? '1' : '0'); } catch (e) { /* ignorar */ }
    const b = $('follow-btn');
    b.setAttribute('aria-pressed', String(on));
    b.classList.toggle('is-on', on);
  }

  // ---------------------------------------------------------------- registro de pruebas
  function obstaclesLabel(sc) {
    return sc.obstacles.length ? sc.obstacles.map(([r, c]) => `(${toMm(r, c)})`).join(' ') : 'ninguno';
  }

  function recordRun(result, forcedOutcome) {
    const fs = result.finalState || {};
    const m = fs.metrics;
    S.runs.push({
      n: S.runs.length + 1,
      program: S.programLabel || 'Editor',
      obstacles: obstaclesLabel(S.scenario),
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
    $('runs-count').textContent = String(S.runs.length);
    const v = (x, suf = '') => (x === null || x === undefined ? '—' : `${x}${suf}`);
    $('runs-tbody').innerHTML = S.runs.length
      ? S.runs.map((r) => {
        const cls = r.outcome === 'Completada' ? 'is-ok' : r.outcome.startsWith('Error') ? 'is-fail' : 'is-partial';
        return `<tr><td class="mono">${r.n}</td><td>${escapeHtml(r.program)}</td><td class="mono">${escapeHtml(r.obstacles)}</td>
          <td class="mono">${v(r.timeS, ' s')}</td><td class="mono" title="${escapeHtml(r.opLabels)}">${r.ops}/2</td>
          <td class="mono">${v(r.contacts)}</td><td class="mono">${v(r.alignErrors)}</td><td class="mono">${v(r.alignMm, ' mm')}</td>
          <td class="${cls}">${escapeHtml(r.outcome)}</td></tr>`;
      }).join('')
      : '<tr><td colspan="9" class="empty-cell">Ejecuta una misión o pulsa «Comparar inicial vs optimizada».</td></tr>';
  }

  function exportRunsCsv() {
    const header = ['n', 'programa', 'obstaculos_mm', 'tiempo_s', 'operaciones', 'detalle_operaciones', 'contactos', 'errores_alineacion', 'desvio_total_mm', 'resultado'];
    const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
    const rows = S.runs.map((r) => [r.n, r.program, r.obstacles, r.timeS, r.ops, r.opLabels, r.contacts, r.alignErrors, r.alignMm, r.outcome].map(q).join(','));
    const blob = new Blob(['﻿' + [header.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pruebas_challenge5.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function compareMissions() {
    if (S.isRunning) return;
    $('compare-btn').disabled = true;
    const prev = S.programLabel;
    try {
      for (const id of ['mision_inicial', 'mision_optimizada']) {
        const f = files.get(id);
        const code = await ensureCode(f);
        const res = await pythonEngine.runLab(code, S.scenario);
        S.programLabel = `${f.name} (comparación)`;
        if (res.ok) recordRun(res);
        else recordRun({ finalState: { missionStatus: 'error', errorLine: res.line } });
      }
      switchPanel('runs');
    } catch (err) {
      setOutcome('is-error', 'No se pudo comparar', `No se pudieron leer los archivos de ejemplos/ (${err.message}).`);
    } finally {
      S.programLabel = prev;
      $('compare-btn').disabled = false;
    }
  }

  // ---------------------------------------------------------------- editor de obstáculos
  const snapTo = (v) => Math.round(v / SNAP) * SNAP;
  const half = () => S.scenario.obstacleHalf ?? 0.46;

  function obstacleIndexAt(pt) {
    const obs = S.scenario.obstacles;
    for (let i = obs.length - 1; i >= 0; i -= 1) {
      if (Math.abs(pt[0] - obs[i][0]) <= half() && Math.abs(pt[1] - obs[i][1]) <= half()) return i;
    }
    return -1;
  }

  function clampObstacle(row, col) {
    const sc = S.scenario;
    const r = Math.min(sc.rows + 0.5 - half(), Math.max(0.5 + half(), snapTo(row)));
    const c = Math.min(sc.cols + 0.5 - half(), Math.max(0.5 + half(), snapTo(col)));
    return [Math.round(r * 100) / 100, Math.round(c * 100) / 100];
  }

  function coversStart(row, col) {
    const [sr, sx] = S.scenario.start;
    const dx = Math.max(Math.abs(sx - col) - half(), 0);
    const dy = Math.max(Math.abs(sr - row) - half(), 0);
    return Math.hypot(dx, dy) < 0.45;
  }

  function editorTooltip(idx) {
    if (idx < 0) return null;
    const [r, c] = S.scenario.obstacles[idx];
    return { text: `obstáculo ${idx + 1}: ${toMm(r, c)} mm`, row: r, col: c };
  }

  function commitObstacleEdit(msg) {
    resetSimulation(true);
    if (msg) setOutcome('is-idle', 'Escenario editado', msg);
  }

  function prepareEdit() {
    if (S.simState.log.length || physics.trail.length > 1) resetSimulation(true);
  }

  function addObstacle(row, col) {
    const pos = clampObstacle(row, col);
    if (coversStart(pos[0], pos[1])) {
      setOutcome('is-incomplete', 'Posición no válida', 'No se puede colocar un obstáculo sobre la zona de salida del robot.');
      return;
    }
    S.scenario.obstacles.push(pos);
    commitObstacleEdit(`Obstáculo agregado en ${toMm(pos[0], pos[1])} mm. Total: ${S.scenario.obstacles.length}.`);
  }

  function removeObstacle(idx) {
    prepareEdit();
    S.scenario.obstacles.splice(idx, 1);
    commitObstacleEdit(`Obstáculo eliminado. Quedan ${S.scenario.obstacles.length}.`);
  }

  function setObsTool(tool) {
    S.obsTool = tool;
    document.querySelectorAll('.obs-tool').forEach((b) => b.classList.toggle('is-active', b.dataset.obsTool === tool));
  }

  const canvas = $('arena-canvas');
  canvas.addEventListener('pointerdown', (e) => {
    if (S.isRunning || e.button !== 0) return;
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, S.scenario);
    if (!pt) return;
    prepareEdit();
    const idx = obstacleIndexAt(pt);
    if (S.obsTool === 'eliminar') {
      if (idx >= 0) removeObstacle(idx);
      return;
    }
    if (idx >= 0) {
      const [r, c] = S.scenario.obstacles[idx];
      S.drag = { idx, dr: pt[0] - r, dc: pt[1] - c };
      renderer.editor.dragIdx = idx;
      canvas.setPointerCapture(e.pointerId);
      canvas.classList.add('is-grabbing');
      return;
    }
    if (S.obsTool === 'agregar') addObstacle(pt[0], pt[1]);
  });

  canvas.addEventListener('pointermove', (e) => {
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, S.scenario);
    const ed = renderer.editor;
    if (S.drag && pt) {
      const pos = clampObstacle(pt[0] - S.drag.dr, pt[1] - S.drag.dc);
      if (!coversStart(pos[0], pos[1])) {
        S.scenario.obstacles[S.drag.idx] = pos;
        physics.refreshSensors();
        updateSensorPanel();
      }
      ed.tooltip = editorTooltip(S.drag.idx);
      return;
    }
    if (S.isRunning || !pt) {
      ed.hoverIdx = -1;
      ed.ghost = null;
      ed.tooltip = null;
      return;
    }
    const idx = obstacleIndexAt(pt);
    ed.hoverIdx = idx;
    ed.tooltip = editorTooltip(idx);
    ed.ghost = S.obsTool === 'agregar' && idx < 0 ? clampObstacle(pt[0], pt[1]) : null;
    canvas.classList.toggle('is-grab', idx >= 0 && S.obsTool !== 'eliminar');
    canvas.classList.toggle('is-delete', idx >= 0 && S.obsTool === 'eliminar');
  });

  function endDrag() {
    if (!S.drag) return;
    const { idx } = S.drag;
    S.drag = null;
    Object.assign(renderer.editor, { dragIdx: -1, hoverIdx: -1, tooltip: null, ghost: null });
    canvas.classList.remove('is-grabbing');
    const [r, c] = S.scenario.obstacles[idx];
    commitObstacleEdit(`Obstáculo ${idx + 1} movido a ${toMm(r, c)} mm. Ejecuta de nuevo para comparar la lectura.`);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    if (!S.drag) Object.assign(renderer.editor, { hoverIdx: -1, ghost: null, tooltip: null });
  });
  canvas.addEventListener('contextmenu', (e) => {
    if (S.isRunning) return;
    const pt = renderer.getPointFromPointer(e.clientX, e.clientY, S.scenario);
    if (!pt) return;
    e.preventDefault();
    const idx = obstacleIndexAt(pt);
    if (idx >= 0) removeObstacle(idx);
  });

  // ---------------------------------------------------------------- separadores redimensionables
  function makeSash(id, onMove) {
    const sash = $(id);
    sash.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sash.setPointerCapture(e.pointerId);
      sash.classList.add('is-dragging');
      const move = (ev) => { onMove(ev); renderer.resize(); editor.layout(); if (S.builder) S.builder.resize(); };
      const up = () => {
        sash.classList.remove('is-dragging');
        sash.removeEventListener('pointermove', move);
        sash.removeEventListener('pointerup', up);
      };
      sash.addEventListener('pointermove', move);
      sash.addEventListener('pointerup', up);
    });
  }
  const root = document.documentElement;
  makeSash('sash-sidebar', (ev) => {
    const w = Math.max(170, Math.min(480, ev.clientX - 48));
    root.style.setProperty('--side-w', `${w}px`);
  });
  makeSash('sash-sim', (ev) => {
    const rect = $('work').getBoundingClientRect();
    const w = Math.max(380, Math.min(rect.width - 300, rect.right - ev.clientX));
    root.style.setProperty('--sim-w', `${w}px`);
  });
  makeSash('sash-panel', (ev) => {
    const rect = $('work').getBoundingClientRect();
    const h = Math.max(80, Math.min(rect.height - 200, rect.bottom - ev.clientY));
    root.style.setProperty('--panel-h', `${h}px`);
  });

  // ---------------------------------------------------------------- pantalla completa (simulador + código)
  function relayout() {
    requestAnimationFrame(() => { renderer.resize(); editor.layout(); if (S.builder) S.builder.resize(); updateTabsScroll(); });
  }

  function setFocusMode(on) {
    document.body.classList.toggle('is-focus', on);
    const b = $('focus-btn');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa: mesa grande con el código al lado';
    $('focus-label').textContent = on ? 'Salir' : 'Pantalla completa';
    if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => { /* el modo enfocado funciona igual sin API */ });
    } else if (!on && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    relayout();
  }
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && document.body.classList.contains('is-focus')) setFocusMode(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('is-focus') && !document.fullscreenElement) setFocusMode(false);
  });

  // ---------------------------------------------------------------- pestañas: desplazamiento sutil
  function updateTabsScroll() {
    const tabs = $('editor-tabs');
    const wrap = $('tabs-wrap');
    const max = tabs.scrollWidth - tabs.clientWidth;
    wrap.classList.toggle('has-left', tabs.scrollLeft > 2);
    wrap.classList.toggle('has-right', tabs.scrollLeft < max - 2);
    const thumb = $('tabs-thumb');
    if (max <= 2) { thumb.hidden = true; return; }
    thumb.hidden = false;
    const ratio = tabs.clientWidth / tabs.scrollWidth;
    thumb.style.width = `${Math.max(30, tabs.clientWidth * ratio)}px`;
    thumb.style.transform = `translateX(${(tabs.scrollLeft / max) * (tabs.clientWidth - Math.max(30, tabs.clientWidth * ratio))}px)`;
  }
  $('editor-tabs').addEventListener('wheel', (e) => {
    const tabs = $('editor-tabs');
    if (tabs.scrollWidth <= tabs.clientWidth) return;
    e.preventDefault();
    tabs.scrollBy({ left: (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY), behavior: 'auto' });
  }, { passive: false });
  $('editor-tabs').addEventListener('scroll', updateTabsScroll, { passive: true });
  new ResizeObserver(updateTabsScroll).observe($('editor-tabs'));

  // ---------------------------------------------------------------- eventos
  $('focus-btn').addEventListener('click', () => setFocusMode(!document.body.classList.contains('is-focus')));
  $('follow-btn').addEventListener('click', () => setFollowLines(!followLines));
  setFollowLines(followLines);
  $('exec-close').addEventListener('click', () => { if (!S.player) { $('exec-bar').hidden = true; editor.layout(); } });

  document.querySelectorAll('.act-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  $('file-tree').addEventListener('click', (e) => {
    const g = e.target.closest('[data-group]');
    if (g) {
      const name = g.dataset.group;
      if (collapsedGroups.has(name)) collapsedGroups.delete(name); else collapsedGroups.add(name);
      renderTree();
      return;
    }
    const item = e.target.closest('[data-file]');
    if (item && !S.isRunning) openFile(item.dataset.file);
  });
  $('new-file-btn').addEventListener('click', newFile);

  $('editor-tabs').addEventListener('click', (e) => {
    const close = e.target.closest('[data-close]');
    if (close) {
      e.stopPropagation();
      if (!S.isRunning) closeTab(close.dataset.close);
      return;
    }
    const tab = e.target.closest('[data-tab]');
    if (!tab || S.isRunning) return;
    if (tab.dataset.tab === '__robot') openRobotTab();
    else openFile(tab.dataset.tab);
  });
  $('editor-tabs').addEventListener('auxclick', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab && e.button === 1 && !S.isRunning) closeTab(tab.dataset.tab);
  });

  $('run-btn').addEventListener('click', () => runMission(false));
  $('step-btn').addEventListener('click', () => runMission(true));
  $('stop-btn').addEventListener('click', requestStop);
  $('reset-btn').addEventListener('click', () => { if (!S.isRunning) { resetSimulation(true); editor.setErrorLine(null); } });

  document.querySelectorAll('.panel-tab').forEach((b) => b.addEventListener('click', () => {
    const work = $('work');
    if (b.classList.contains('is-active') && !work.classList.contains('is-panel-collapsed')) {
      work.classList.add('is-panel-collapsed');
      requestAnimationFrame(() => { renderer.resize(); editor.layout(); });
    } else {
      switchPanel(b.dataset.panel);
    }
  }));
  $('terminal-clear').addEventListener('click', () => { term.length = 0; renderTerminal(); });
  $('sb-problems').addEventListener('click', () => switchPanel('problems'));
  $('problems-list').addEventListener('click', (e) => {
    const li = e.target.closest('[data-line]');
    if (li) editor.revealLine(Number(li.dataset.line));
  });
  $('log-tbody').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-line]');
    if (tr && S.activeTab !== '__robot') editor.revealLine(Number(tr.dataset.line));
  });

  document.querySelectorAll('.obs-tool').forEach((b) => b.addEventListener('click', () => setObsTool(b.dataset.obsTool)));
  $('obstacle-list').addEventListener('click', (e) => {
    const del = e.target.closest('[data-del]');
    if (del && !S.isRunning) removeObstacle(Number(del.dataset.del));
  });
  $('obs-add-btn').addEventListener('click', () => {
    if (S.isRunning) return;
    // Busca un lugar libre en la fila central, de derecha a izquierda
    for (const col of [5, 6, 4, 5.5, 2.5, 7.5]) {
      for (const row of [3, 2, 4, 1, 5]) {
        const busy = S.scenario.obstacles.some(([r, c]) => Math.abs(r - row) < 0.8 && Math.abs(c - col) < 0.8);
        if (!busy && !coversStart(row, col)) { prepareEdit(); addObstacle(row, col); return; }
      }
    }
  });
  $('obs-restore-btn').addEventListener('click', () => {
    if (S.isRunning) return;
    S.scenario = Core.cloneScenario(SCENARIOS.cohete);
    commitObstacleEdit('Se restauraron los obstáculos originales del escenario.');
  });

  $('ref-search').addEventListener('input', renderReference);
  $('ref-list').addEventListener('click', (e) => {
    const item = e.target.closest('.ref-item');
    if (!item || S.activeTab === '__robot' || !S.activeTab) return;
    if (item.dataset.snippet) {
      const s = SNIPPETS.find((x) => x.label === item.dataset.snippet);
      if (s) editor.insertSnippet(s.body);
      return;
    }
    const m = SPIKE_API[item.dataset.mod].members[item.dataset.name];
    const body = `${m.awaitable ? 'await ' : ''}${item.dataset.mod}.${m.snippet || item.dataset.name}`;
    editor.insertSnippet(body);
  });

  $('build-steps').addEventListener('click', (e) => {
    const li = e.target.closest('[data-step]');
    if (li && S.builder) S.builder.goTo(Number(li.dataset.step));
  });
  $('builder-prev').addEventListener('click', () => S.builder && S.builder.prev());
  $('builder-next').addEventListener('click', () => S.builder && S.builder.next());
  $('builder-rotate').addEventListener('click', () => {
    if (!S.builder) return;
    const on = S.builder.toggleRotate();
    $('builder-rotate').textContent = `Girar: ${on ? 'sí' : 'no'}`;
    $('builder-rotate').setAttribute('aria-pressed', String(on));
  });

  pythonEngine.onStatusChange((st) => {
    const el = $('sb-python');
    const map = {
      idle: ['dot-loading', 'Python: en espera'],
      loading: ['dot-loading', 'Python: cargando Pyodide…'],
      ready: ['dot-ready', 'Python 3 (Pyodide) listo'],
      fallback: ['dot-error', 'Python sin conexión']
    };
    const [dot, text] = map[st] || map.idle;
    el.innerHTML = `<i class="dot ${dot}"></i>${text}`;
  });

  new ResizeObserver(() => renderer.resize()).observe($('canvas-viewport'));
  window.addEventListener('resize', () => renderer.resize());

  // ---------------------------------------------------------------- arranque
  (async function boot() {
    restoreFiles();
    renderTree();
    renderTabs();
    renderRunsTable();
    renderProblems();
    resetSimulation(true);
    pythonEngine.init();
    const kind = await editor.init();
    $('sb-editor').textContent = kind === 'monaco' ? 'Python 3 · SPIKE App 3' : 'Python 3 · editor simple (sin Monaco)';
    await openFile('mision_inicial');
    termWrite('Simulador SPIKE Prime · Challenge #5. Abre un archivo y pulsa Ejecutar (Ctrl+Enter).', 't-dim');
    termWrite('Escribe "motor_pair." o "force_sensor." en el editor para ver el autocompletado.', 't-dim');
  })();

  let lastTs = performance.now();
  function frameLoop(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (S.player) tickPlayer(dt);
    physics.stepPhysics(dt);
    if (S.isRunning || S.drag) updateSensorPanel();
    renderer.render(physics, S.scenario, S.simState, ts / 1000, true);
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
})();
