import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { SCENARIOS, OFFICIAL_CASES, LAB_EXAMPLES } = require('../js/scenarios.js');
const Core = require('../js/simulator-core.js');
const PyEngine = require('../js/python-engine.js');

function runPythonValidator(code) {
  const script = `${PyEngine.PYTHON_AST_VALIDATOR_CODE}\nimport sys\nprint(validar_codigo_oficial(sys.stdin.read()))`;
  const stdout = execFileSync('python', ['-c', script], {
    input: code,
    encoding: 'utf8'
  });
  return JSON.parse(stdout.trim());
}

function runPythonLab(code, scenario) {
  const script = `${PyEngine.PYTHON_LAB_RUNNER_CODE}\nprint(ejecutar_codigo_laboratorio(${JSON.stringify(code)}, ${JSON.stringify(JSON.stringify(scenario))}))`;
  const stdout = execFileSync('python', ['-'], {
    input: script,
    encoding: 'utf8',
    maxBuffer: 1 << 28
  });
  return JSON.parse(stdout.trim());
}

function runOfficialEndToEnd(code, scenario = SCENARIOS.oficial) {
  const val = runPythonValidator(code);
  if (!val.ok) {
    return { phase: 'validacion', validation: val, state: Core.createInitialState(scenario) };
  }
  const res = Core.runValidatedActions(scenario, val.actions);
  return { phase: 'ejecucion', validation: val, ...res };
}

console.log('=== Verificando los 6 casos oficiales + caso adicional con Python ast.parse real ===');

// Caso 1: Entrega exitosa
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'exito');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión completada');
  assert.equal(out.finalState.row, 3);
  assert.equal(out.finalState.col, 4);
  assert.equal(out.finalState.energy, 3);
  assert.equal(out.finalState.moduleState, 'entregado');
  console.log('PASS Caso 1: Entrega exitosa -> (3,4), energía 3, entregado');
}

// Caso 2: Choque con obstáculo
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'obstaculo');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión detenida por error');
  assert.equal(out.errorLine, 4);
  assert.equal(out.finalState.row, 1);
  assert.equal(out.finalState.col, 3);
  assert.equal(out.finalState.energy, 6);
  assert.equal(out.finalState.moduleState, 'a bordo');
  assert.match(out.summaryDetail, /obstáculo en \(2, 3\)/i);
  console.log('PASS Caso 2: Choque con obstáculo -> línea 4, (1,3), energía 6, a bordo');
}

// Caso 3: Salida del mapa
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'limite');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión detenida por error');
  assert.equal(out.errorLine, 1);
  assert.equal(out.finalState.row, 1);
  assert.equal(out.finalState.col, 1);
  assert.equal(out.finalState.energy, 8);
  assert.equal(out.finalState.moduleState, 'disponible');
  assert.match(out.summaryDetail, /Salida del mapa/i);
  console.log('PASS Caso 3: Salida del mapa -> línea 1, (1,1), energía 8, disponible');
}

// Caso 4: Entrega sin carga
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'carga');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión detenida por error');
  assert.equal(out.errorLine, 6);
  assert.equal(out.finalState.row, 3);
  assert.equal(out.finalState.col, 4);
  assert.equal(out.finalState.energy, 3);
  assert.equal(out.finalState.moduleState, 'disponible');
  console.log('PASS Caso 4: Entrega sin carga -> línea 6, (3,4), energía 3, disponible');
}

// Caso 5: Energía agotada
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'energia');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión detenida por error');
  assert.equal(out.errorLine, 9);
  assert.equal(out.finalState.row, 1);
  assert.equal(out.finalState.col, 1);
  assert.equal(out.finalState.energy, 0);
  assert.equal(out.finalState.moduleState, 'disponible');
  assert.match(out.summaryDetail, /Falta de energía/i);
  console.log('PASS Caso 5: Energía agotada -> línea 9, (1,1), energía 0, disponible');
}

// Caso 6: Instrucción desconocida (fase de validación, estado inicial intacto)
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'codigo');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.ok, false);
  assert.equal(out.validation.line, 2);
  assert.equal(out.state.row, 1);
  assert.equal(out.state.col, 1);
  assert.equal(out.state.energy, 8);
  assert.equal(out.state.moduleState, 'disponible');
  console.log('PASS Caso 6: Instrucción desconocida -> línea 2 rechazada, estado inicial intacto');
}

// Caso 7 adicional: Misión incompleta
{
  const c = OFFICIAL_CASES.find((x) => x.id === 'incompleta');
  const out = runOfficialEndToEnd(c.code);
  assert.equal(out.phase, 'ejecucion');
  assert.equal(out.summaryTitle, 'Misión incompleta');
  assert.equal(out.finalState.row, 1);
  assert.equal(out.finalState.col, 2);
  assert.equal(out.finalState.energy, 7);
  assert.equal(out.finalState.moduleState, 'disponible');
  console.log('PASS Caso 7: Misión incompleta -> (1,2), energía 7, disponible');
}

console.log('\n=== Verificando reglas estrictas de ast.parse y casos borde ===');

// Rechazar argumentos con nombre
{
  const out = runOfficialEndToEnd('mover(direccion="este")');
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.line, 1);
  assert.match(out.validation.reason, /argumentos con nombre/i);
}

// Rechazar dirección inválida
{
  const out = runOfficialEndToEnd('mover("este")\nmover("arriba")');
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.line, 2);
}

// Rechazar argumentos en recoger()
{
  const out = runOfficialEndToEnd('recoger(1)');
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.line, 1);
}

// Rechazar sentencias de control en Modo Oficial
{
  const out = runOfficialEndToEnd('mover("este")\nfor i in range(2):\n    mover("sur")');
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.line, 2);
}

// Rechazar error de sintaxis Python
{
  const out = runOfficialEndToEnd('mover("este"\nrecoger()');
  assert.equal(out.phase, 'validacion');
  assert.equal(out.validation.ok, false);
}

// Paridad del respaldo JS offline
{
  for (const c of OFFICIAL_CASES) {
    const pyVal = runPythonValidator(c.code);
    const jsVal = PyEngine.validateOfficialFallbackJS(c.code);
    assert.equal(jsVal.ok, pyVal.ok, `Paridad ok para ${c.id}`);
    if (pyVal.ok) {
      assert.deepEqual(jsVal.actions, pyVal.actions, `Paridad actions para ${c.id}`);
    } else {
      assert.equal(jsVal.line, pyVal.line, `Paridad line para ${c.id}`);
    }
  }
}
console.log('PASS Reglas estrictas AST y paridad respaldo JS');

console.log('\n=== Verificando los programas reales de SPIKE Prime (Hub + Motores + Sensores) ===');
for (const ex of LAB_EXAMPLES) {
  const sc = SCENARIOS[ex.scenarioId];
  const res = runPythonLab(ex.code, sc);
  assert.equal(res.ok, true, `SPIKE ok para ${ex.id}`);
  if (ex.expectedStatus === 'incompleta') {
    const summary = Core.buildOutcomeSummary(res.finalState);
    assert.equal(summary.summaryTitle, 'Misión incompleta', `SPIKE incompleta para ${ex.id}`);
  } else {
    assert.equal(res.finalState.missionStatus, 'completada', `SPIKE completada para ${ex.id}: ${res.finalState.errorDetail}`);
    assert.equal(res.finalState.moduleState, 'entregado', `SPIKE entregado para ${ex.id}`);
  }
  console.log(`PASS ${ex.label} -> (${res.finalState.row},${res.finalState.col}), energía ${res.finalState.energy}`);
}

console.log('\n=== Verificando que Python 3 Real solo acepta la API real de SPIKE Prime ===');
{
  const sc = SCENARIOS.oficial;
  const legacyCalls = ['mover("este")', 'avanzar()', 'girar_derecha()', 'recoger()', 'entregar()', 'abrir_garra()', 'r = Rover()'];
  for (const call of legacyCalls) {
    const res = runPythonLab(`print("inicio")\n${call}`, sc);
    assert.equal(res.finalState.missionStatus, 'error', `Laboratorio debe rechazar ${call}`);
    assert.equal(res.finalState.errorLine, 2, `Línea de error para ${call}`);
    assert.match(res.finalState.errorDetail, /no existe en un Hub SPIKE Prime real/, `Mensaje claro para ${call}`);
    assert.equal(res.steps.length, 0, `Sin movimientos para ${call}`);
  }
  const imp = runPythonLab('from spike_orbital import Rover', sc);
  assert.equal(imp.finalState.missionStatus, 'error', 'Laboratorio debe rechazar spike_orbital');
  assert.match(imp.finalState.errorDetail, /spike_orbital no existe en SPIKE Prime/, 'Mensaje claro para spike_orbital');
  for (const ex of LAB_EXAMPLES) {
    assert.doesNotMatch(ex.code, /\b(mover|recoger|entregar|avanzar|girar_derecha|girar_izquierda|abrir_garra|cerrar_garra)\s*\(|spike_orbital/,
      `El ejemplo ${ex.id} debe usar solo API real de SPIKE Prime`);
  }
}
console.log('PASS API simplificada rechazada en Python 3 Real (solo vale en Rúbrica AST)');

console.log('\n=== Challenge #5 · Sensores, escenario configurable, intérprete y misión ===');
{
  const base = SCENARIOS.cohete;
  const conObstaculos = (obstacles) => ({ ...JSON.parse(JSON.stringify(base)), obstacles });
  const HEAD = 'from hub import port\nimport motor, motor_pair, runloop, color, color_sensor, distance_sensor, force_sensor\n';
  const app3 = (body) => `${HEAD}async def main():\n    motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)\n${body.split('\n').map((l) => `    ${l}`).join('\n')}\nrunloop.run(main())\n`;

  // Color: la zona de salida es azul; al tocar la sección el sensor ve la marca amarilla
  {
    const res = runPythonLab(app3([
      'print("salida", color_sensor.color(port.E))',
      'motor_pair.move(motor_pair.PAIR_1, 0, velocity=200)',
      'while not force_sensor.pressed(port.F):',
      '    await runloop.sleep_ms(10)',
      'motor_pair.stop(motor_pair.PAIR_1)',
      'print("seccion", color_sensor.color(port.E), color.YELLOW)'
    ].join('\n')), base);
    assert.equal(res.finalState.missionStatus, 'incompleta', res.finalState.errorDetail);
    assert.match(res.stdout, /salida 3\b/);
    assert.match(res.stdout, /seccion 7 7/);
    console.log('PASS Color: salida = color.BLUE (3), marca de la sección = color.YELLOW (7)');
  }

  // Fuerza: avanzar hasta tocar la sección; el robot se detiene frente a la pieza
  {
    const res = runPythonLab(app3([
      'motor_pair.move(motor_pair.PAIR_1, 0, velocity=300)',
      'while not force_sensor.pressed(port.F):',
      '    await runloop.sleep_ms(10)',
      'motor_pair.stop(motor_pair.PAIR_1)',
      'print("fuerza", force_sensor.force(port.F), force_sensor.pressed(port.F))'
    ].join('\n')), base);
    assert.match(res.stdout, /fuerza (\d+) True/);
    const f = Number(res.stdout.match(/fuerza (\d+)/)[1]);
    assert.ok(f >= 30 && f <= 100, `fuerza en decinewtons: ${f}`);
    assert.ok(res.finalState.x < 3 - 0.15, 'el robot no atraviesa la sección');
    assert.equal(res.finalState.contacts, 0, 'tocar una pieza no cuenta como contacto con obstáculo');
    console.log(`PASS Fuerza: pressed() = True al tocar la sección (${f} dN) y el robot se detiene`);
  }

  // Ultrasónico: -1 sin obstáculo; mide al agregarlo; la lectura cambia al moverlo
  {
    const prog = app3('print("d", distance_sensor.distance(port.D))');
    const sinObs = runPythonLab(prog, { ...conObstaculos([]), components: [] });
    const obsLejos = runPythonLab(prog, { ...conObstaculos([[3, 5]]), components: [] });
    const obsCerca = runPythonLab(prog, { ...conObstaculos([[3, 4]]), components: [] });
    const lect = (r) => Number(r.stdout.match(/d (-?\d+)/)[1]);
    assert.equal(lect(sinObs), -1, 'sin obstáculo al frente devuelve -1');
    assert.equal(lect(obsLejos), 648, 'obstáculo en (3,5): 4.6 - 1.36 celdas = 648 mm');
    assert.equal(lect(obsCerca), 448, 'obstáculo movido a (3,4): 448 mm');
    console.log(`PASS Ultrasónico: sin obstáculo -1 · agregado ${lect(obsLejos)} mm · movido ${lect(obsCerca)} mm`);
  }

  // Paridad: las lecturas en vivo del editor (JS) coinciden con las del intérprete (Python)
  {
    const { computeSensorsC5 } = require('../js/physics.js');
    const NOMBRE = { 0: 'black', 3: 'blue', 6: 'green', 7: 'yellow', 9: 'red', 10: 'white' };
    for (const obs of [[], [[3, 5]], [[3, 2.2]], [[2.6, 3.7], [4, 6]]]) {
      const sc = { ...conObstaculos(obs) };
      const py = runPythonLab(app3('print("s", distance_sensor.distance(port.D), color_sensor.color(port.E), force_sensor.force(port.F))'), sc);
      const [, d, c, f] = py.stdout.match(/s (-?\d+) (\d+) (\d+)/).map(Number);
      const js = computeSensorsC5(sc, { x: sc.start[1], y: sc.start[0], angle: 0 },
        sc.components.map((k) => ({ x: k.col, y: k.row, state: 'disponible' })));
      assert.deepEqual([js.distMm, js.color, js.forceDn], [d, NOMBRE[c], f], `paridad con obstáculos ${JSON.stringify(obs)}`);
    }
    console.log('PASS Paridad de sensores JS (lectura en vivo) = Python (ejecución)');
  }

  // Catálogo del editor (autocompletado/referencia) = funciones reales del intérprete
  {
    const { SPIKE_API } = require('../js/spike-api.js');
    const checks = [];
    for (const [mod, spec] of Object.entries(SPIKE_API)) {
      for (const name of Object.keys(spec.members)) {
        const owner = ['port', 'light_matrix', 'motion_sensor', 'sound'].includes(mod) ? `hub.${mod}` : mod;
        checks.push(`print("${mod}.${name}", hasattr(${owner}, "${name}"))`);
      }
    }
    const prog = `import hub, motor, motor_pair, runloop, color, color_sensor, distance_sensor, force_sensor\n${checks.join('\n')}\n`;
    const res = runPythonLab(prog, base);
    const missing = res.stdout.split('\n').filter((l) => l.endsWith('False'));
    assert.deepEqual(missing, [], `Funciones documentadas que no existen en el intérprete: ${missing.join(', ')}`);
    console.log(`PASS Catálogo del editor: ${checks.length} llamadas documentadas existen en el intérprete`);
  }

  // Obstáculo sólido: el robot se detiene, registra el contacto y el programa continúa
  {
    const res = runPythonLab(app3([
      'await motor_pair.move_for_degrees(motor_pair.PAIR_1, 3000, 0, velocity=400)',
      'print("sigue", force_sensor.pressed(port.F))'
    ].join('\n')), { ...conObstaculos([[3, 4]]), components: [] });
    assert.equal(res.finalState.contacts, 1);
    assert.ok(res.finalState.x < 4 - 0.4, 'no atraviesa el obstáculo');
    assert.match(res.stdout, /sigue True/);
    assert.notEqual(res.finalState.missionStatus, 'error');
    console.log('PASS Obstáculo sólido: contacto registrado, sensor de fuerza presionado, sin atravesarlo');
  }

  // Instrucción no admitida: error claro con número de línea
  {
    const res = runPythonLab(app3('motor_pair.volar(motor_pair.PAIR_1)'), base);
    assert.equal(res.finalState.missionStatus, 'error');
    assert.equal(res.finalState.errorLine, 5);
    assert.match(res.finalState.errorDetail, /motor_pair\.volar no está admitida/);
    const imp = runPythonLab('import camara\n', base);
    assert.match(imp.finalState.errorDetail, /módulo 'camara' no está disponible/);
    console.log('PASS Instrucción no admitida: línea 5 + mensaje claro; módulo inexistente rechazado');
  }

  // Control de ciclos prolongados
  {
    const sinFin = runPythonLab('x = 0\nwhile True:\n    x += 1\n', base);
    assert.equal(sinFin.finalState.missionStatus, 'error');
    assert.match(sinFin.finalState.errorDetail, /Límite de ejecución/);
    assert.ok([2, 3].includes(sinFin.finalState.errorLine));
    const espera = runPythonLab(app3('while True:\n    await runloop.sleep_ms(100)'), base);
    assert.match(espera.finalState.errorDetail, /Límite de tiempo simulado/);
    console.log('PASS Ciclos: límite de líneas ejecutadas y límite de tiempo simulado con línea de error');
  }

  // Misión: versión inicial y optimizada en el mismo escenario
  {
    const ini = runPythonLab(readFileSync(new URL('../ejemplos/mision_inicial.py', import.meta.url), 'utf8'), base);
    const opt = runPythonLab(readFileSync(new URL('../ejemplos/mision_optimizada.py', import.meta.url), 'utf8'), base);
    for (const [nombre, r] of [['inicial', ini], ['optimizada', opt]]) {
      assert.equal(r.finalState.missionStatus, 'completada', `${nombre}: ${r.finalState.summaryDetail}`);
      assert.deepEqual(r.finalState.metrics.operationLabels, ['Sección integrada', 'Punta colocada']);
      assert.equal(r.finalState.metrics.contacts, 0);
    }
    assert.ok(opt.finalState.metrics.simTimeS < ini.finalState.metrics.simTimeS, 'la optimizada es más rápida');
    assert.ok(opt.finalState.metrics.alignMmTotal < ini.finalState.metrics.alignMmTotal, 'la optimizada alinea mejor');
    const m = (r) => `${r.finalState.metrics.simTimeS} s, desvío ${r.finalState.metrics.alignMmTotal} mm`;
    console.log(`PASS Misión 2/2 · inicial ${m(ini)} · optimizada ${m(opt)}`);

    // Seguimiento línea a línea: tiempos crecientes, pila con main, variables y print sincronizados
    const tr = ini.lineTrace;
    assert.ok(tr.length > 50 && !ini.lineTraceTruncated, 'hay seguimiento completo');
    for (let i = 1; i < tr.length; i += 1) assert.ok(tr[i][1] >= tr[i - 1][1], 'el tiempo no retrocede');
    assert.ok(tr.some((e) => typeof e[2] === 'string' && e[2].startsWith('main')), 'registra que se ejecuta dentro de main');
    assert.ok(tr.some((e) => e[3] && Object.keys(e[3]).length > 0), 'registra variables');
    assert.equal(tr[tr.length - 1][1] <= ini.endTimeMs, true);
    const lastFrame = ini.steps.at(-1).frames.at(-1).t;
    assert.ok(Math.abs(ini.endTimeMs - lastFrame) < 50, 'el final del seguimiento coincide con el último cuadro');
    const prog = app3('x = 3\nprint("hola", x)\nawait runloop.sleep_ms(200)\nprint("fin")');
    const pr = runPythonLab(prog, base);
    assert.equal(pr.printEvents.length >= 2, true);
    const lineOf = (k) => pr.lineTrace[pr.printEvents[k][0]][0];
    assert.ok(lineOf(0) < lineOf(pr.printEvents.length - 1), 'cada print se asocia con su línea');
    assert.equal(pr.lineTrace[pr.printEvents[pr.printEvents.length - 1][0]][1], 200, 'el último print ocurre a los 200 ms');
    console.log(`PASS Seguimiento línea a línea: ${tr.length} líneas con tiempo, pila y variables; print sincronizado`);
  }

  // Retos espaciales: cada mapa tiene los elementos del escenario y una solución que cumple todas sus metas
  {
    const resumen = [];
    for (const id of ['luna', 'marte', 'europa']) {
      const sc = SCENARIOS[id];
      assert.ok(sc.challenge5 && sc.pad && sc.components.length === 2, `${id}: escenario completo`);
      for (const want of ['start', 'seccion', 'punta', 'pad']) assert.ok(sc.marks.some((m) => m.for === want), `${id}: marca ${want}`);
      const r = runPythonLab(readFileSync(new URL(`../ejemplos/retos/${id}.py`, import.meta.url), 'utf8'), sc);
      const m = r.finalState.metrics;
      assert.equal(r.finalState.missionStatus, 'completada', `${id}: ${r.finalState.summaryDetail}`);
      for (const g of sc.reto.metas) {
        if (g.tipo === 'ops') assert.ok(m.operations >= g.valor, `${id}: ${g.texto}`);
        if (g.tipo === 'contactos') assert.ok(m.contacts <= g.valor, `${id}: ${g.texto}`);
        if (g.tipo === 'tiempo') assert.ok(m.simTimeS <= g.valor, `${id}: ${g.texto} (${m.simTimeS} s)`);
        if (g.tipo === 'desvio') assert.ok(m.alignMmTotal <= g.valor, `${id}: ${g.texto} (${m.alignMmTotal} mm)`);
      }
      resumen.push(`${id} ${m.simTimeS} s/${m.alignMmTotal} mm`);
    }
    console.log(`PASS Retos espaciales resueltos con todas sus metas: ${resumen.join(' · ')}`);
  }

  // Interfaz: cada botón con id del index.html tiene un manejador en app.js (evita botones muertos)
  {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
    const ids = [...html.matchAll(/<button[^>]*\sid="([^"]+)"/g)].map((m) => m[1]);
    const sinManejador = ids.filter((id) => !app.includes(`$('${id}').addEventListener`) && !app.includes(`$('${id}').onclick`));
    assert.deepEqual(sinManejador, [], `Botones sin manejador: ${sinManejador.join(', ')}`);
    console.log(`PASS Interfaz: los ${ids.length} botones con id tienen manejador (incluye Comparar, Exportar CSV y Limpiar)`);
  }
}

console.log('\nTodas las verificaciones pasaron correctamente.');
