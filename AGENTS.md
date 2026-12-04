# AGENTS.md · Challenge #5: Ensamblaje autónomo del cohete

Proyecto: simulador web (HTML + JS vanilla + Pyodide) de LEGO SPIKE Prime.
Base: código del Challenge #4 (repo `Simulador_SpikePrime_IntRobotica`, commit `4c85764`).
Enunciado completo: `Documentación/Trabajo final · Challenge #5 _ Fundamentos de Robótica.html`.
Entrega: **1 de diciembre de 2026** · 40 puntos.

## Reglas de trabajo
- Responder y comentar en español. Identificadores de código en inglés o español según el archivo existente.
- Sin build ni dependencias nuevas: debe seguir corriendo con `python -m http.server 8080`.
- Ejecutar `node tests/verify_simulator.mjs` antes de cada commit y ampliar las pruebas al agregar funciones.
- Commits pequeños con prefijo convencional (`feat(sensores): ...`).

## Arquitectura existente (reutilizar, no reescribir)
- `js/simulator-core.js`: estado del robot y del mapa.
- `js/physics.js`: cinemática diferencial y colisiones.
- `js/renderer.js`: vista 2D.
- `js/python-engine.js`: intérprete Python (Pyodide) y módulos SPIKE simulados. Ya existen `from spike import ...` (clásico) y la API App 3 (`hub`, `motor`, `motor_pair`, `runloop`, `distance_sensor`, `color_sensor`).
- `js/scenarios.js`: escenarios y programas de ejemplo.
- `js/app.js`: UI estilo VS Code (explorador, pestañas, terminal, problemas, editor de obstáculos, registro de pruebas).
- `js/editor.js`: editor Monaco (CDN) con autocompletado/hover/firma/avisos SPIKE; respaldo <textarea> sin internet.
- `js/spike-api.js`: catálogo de la API admitida (autocompletado y Referencia). Hay prueba que verifica que cada entrada existe en el intérprete.
- `js/robot-builder.js`: visor 3D de armado (three.js vía import map, módulo ES cargado con import()).

## Estado (2026-11-30)
Implementado y probado (`node tests/verify_simulator.mjs`): requisitos 1 a 6 y los entregables README.md, ejemplos/ e Informe.md.
Informe completo (integrantes José Baca y Michael Wong; docente José Durán García) y su versión Word `Documentación/Informe_Challenge5.docx` (estilo UAM). Video de demostración grabado (fuera del repo). Pendiente del equipo: pegar el enlace de Google Drive del video en el informe.
Mejora opcional: elegir el lado del desvío con el ultrasónico (ver Informe §5.3).

Notas de arquitectura del Challenge #5:
- El escenario `cohete` (`challenge5: true`) activa obstáculos sólidos sin abortar, tiempo simulado, piezas y plataforma.
- La geometría de sensores está duplicada en `python-engine.js` (constantes FORCE_TIP, DIST_OFFSET...) y en `physics.js` (`SENSOR_GEOMETRY`) para las lecturas en vivo. Si cambias una, cambia la otra (hay prueba de paridad).
- El código Python vive dentro de un template literal de JS: no usar comillas invertidas, `${` ni barras invertidas.
- Mapas: `SCENARIOS.cohete` (Tierra, oficial; las misiones y pruebas usan este), `luna`, `marte`, `europa`. Cada mapa tiene `theme` (ambientación en renderer.js `THEMES`; el tapete se lee siempre blanco), `reto.metas` (tipos ops/contactos/tiempo/desvio, evaluadas en app.js `evaluateReto`) y marcas con `for` (start/seccion/punta/pad) que se mueven con su elemento en el editor. Las soluciones están en `ejemplos/retos/` y hay prueba que verifica todas las metas. Al iniciar siempre se carga la Tierra; Comparar fuerza la Tierra.
- Seguimiento línea a línea: el `sys.settrace` del intérprete guarda `lineTrace` ([línea, ms, pila "main@69 › f" o 0, variables o 0]; 0 = sin cambio) y `printEvents` ([índice, texto]). En `app.js`, `startPlayer`/`tickPlayer` avanzan un reloj simulado: `physics.applyTime(t)` mueve el robot con la línea de tiempo de cuadros y el editor resalta la línea, la estela y las líneas que llamaron. Sin `lineTrace` se usa la reproducción anterior por acciones.

## Requisitos (prioridad según la rúbrica)
1. **API App 3 como principal**: `async def main()` + `runloop.run(main())`, `await` en movimientos. Documentar el subconjunto admitido.
   - `motor_pair.pair`, `move_for_degrees`, `move_for_time`, `move_tank_for_degrees`, `stop`; `motor.run_for_degrees` (manipulador, puerto C).
2. **Sensores (12 pts)**, con puertos virtuales y ubicación dibujada en el robot, y lecturas en vivo en un panel:
   - Color: `color_sensor.color(port.X)` lee la marca bajo el sensor.
   - **Fuerza/tacto (implementado)**: módulo `force_sensor` con `pressed(port)` y `force(port)`, activo al contactar un objeto frente al punto de montaje. El robot no atraviesa obstáculos sólidos.
   - Ultrasónico: `distance_sensor.distance(port)` en **milímetros**; devuelve **-1** si no hay lectura válida (fuera de alcance, ~2000 mm). Documentarlo.
3. **Escenario configurable (8 pts)**: zona de salida, componentes del cohete (punta y sección), zonas de ensamblaje con marcas de color; **agregar, mover y eliminar obstáculos** con el mouse antes de ejecutar; reiniciar y repetir con la misma configuración.
4. **Intérprete (10 pts)**: botones Ejecutar y Detener; errores con número de línea; límite de iteraciones/tiempo para ciclos; rechazo claro de llamadas no admitidas.
5. **Misión (10 pts)**: un programa autónomo que haga 2 operaciones verificables (colocar la punta e integrar una sección) y use los 3 sensores para decidir. Al final, mostrar el **tiempo simulado** y las **operaciones logradas**.
6. **Pruebas y optimización**: versión inicial y versión ajustada de la misión, con el mismo escenario; registrar tiempo, operaciones, contactos y errores de alineación (tabla exportable o visible en la UI).
   - Pruebas que pide el enunciado: reconocer una marca de color, reaccionar al contacto, detectar un obstáculo agregado, **mover ese obstáculo y repetir el mismo programa para mostrar que la lectura cambia**, y probar una instrucción no compatible.

## Entregables a generar en el repo
- `README.md`: instrucciones de ejecución y **lista de llamadas Python admitidas**.
- `ejemplos/mision_inicial.py` y `ejemplos/mision_optimizada.py`.
- `Documentación/Informe.md`: elementos reutilizados del Challenge #4 (mínimo 2), IA utilizada, un prompt relevante, un ajuste validado y resultados de las pruebas.
- **Video de demostración** (lo graba el equipo, se entrega en UAM-Virtual): cómo se ingresa el código, cómo se configura un obstáculo, cómo reaccionan los 3 sensores y cómo se ejecuta la misión autónoma. La UI debe facilitar estas escenas.

## Commits
- Autor único: el usuario. **No agregar trailers `Co-Authored-By` ni `Claude-Session`** en los mensajes de commit.
