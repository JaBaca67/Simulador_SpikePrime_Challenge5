# Informe · Challenge #5: Ensamblaje autónomo del cohete

**Curso:** Fundamentos de Robótica · **Entrega:** 1 de diciembre de 2026
**Integrantes:** José Baca · Michael Wong
**Docente:** José Durán García
**Repositorio:** https://github.com/JaBaca67/Simulador_SpikePrime_Challenge5

## 1. Resumen

Ampliamos el simulador del Challenge #4 hasta convertirlo en un simulador de LEGO SPIKE Prime que:

- ejecuta programas Python con la sintaxis de **SPIKE App 3**;
- simula **tres sensores** con puertos virtuales: color (E), fuerza (F) y ultrasónico (D);
- permite **agregar, mover y eliminar obstáculos con el mouse** antes de ejecutar;
- corre una misión autónoma con **dos operaciones verificables**: integrar la sección del cohete en la plataforma y colocar la punta sobre ella.

Al terminar muestra el tiempo simulado y las operaciones logradas, y registra cada ejecución para comparar versiones.

Todas las pruebas y resultados de este informe usan la **mesa oficial** del Challenge #5 (mapa «Tierra · Plataforma de lanzamiento»).

Como extensión agregamos:
- tres **retos espaciales** con las mismas reglas: Luna, Marte y Europa. Cada uno tiene metas evaluadas automáticamente y una solución de referencia verificada;
- un editor de mapa que también mueve las piezas, la plataforma y la salida;
- un visor 3D del robot con piezas estilo LEGO Technic y puntos interactivos;
- el seguimiento línea a línea del programa durante la ejecución.

## 2. Elementos reutilizados del Challenge #4

El primer commit del repositorio (`51be69c`) es una copia exacta del simulador del Challenge #4 (commit `4c85764`). Todo cambio posterior es trabajo del Challenge #5.

| Elemento del Challenge #4 | Qué se conservó | Qué se adaptó para SPIKE Prime |
|---|---|---|
| **Cinemática diferencial** (`_drive_differential` en `js/python-engine.js`) | Ruedas de 17,6 cm de circunferencia; un giro de 180° de rueda equivale a 90° de robot; la posición se integra en el tiempo. | Integración a 120 Hz con un **reloj de tiempo simulado**. Movimiento **continuo** (`motor_pair.move` hasta `stop`). Los choques **detienen** al robot sin abortar el programa. |
| **Modelo del mapa** (`SCENARIOS`, filas × columnas, obstáculos) | Coordenadas fila/columna con celdas de 200 mm, lista de obstáculos y punto de salida. | Escenario `cohete` de 1600 × 1000 mm. Las posiciones **admiten decimales**, por lo que los obstáculos se mueven en pasos de 20 mm. Se agregaron marcas de color, piezas del cohete y plataforma. |
| **Estado del robot y registro de acciones** (`_push_step`, bitácora, fotogramas) | Cada orden genera un paso con línea, acción, resultado y fotogramas para animarlo. | Cada paso guarda además el tiempo simulado, la posición en mm y las lecturas de los sensores, que se muestran en vivo. |
| **Validación de instrucciones** (`_explicar_error`, rechazo de la API simplificada) | Mensajes de error con número de línea; rechazo de `mover()` y del resto de la API simplificada. | Rechazo de **cualquier llamada SPIKE no documentada**, por ejemplo `motor_pair.volar`, y de módulos inexistentes. Se agregaron límites de 200 000 líneas y 300 s simulados para los ciclos. |
| **Interfaz** (editor con números de línea, resaltado de la línea activa, animación, Paso/Reiniciar) | La idea de resaltar la línea que se ejecuta mientras el robot se mueve, la bitácora y los botones Paso/Reiniciar. | Rediseño al estilo **Visual Studio Code**: editor Monaco con autocompletado y ayudas de la API SPIKE en español, explorador de archivos, panel de problemas y terminal. Además: botón **Detener**, lecturas de sensores en vivo, editor de obstáculos, **visor 3D del armado del robot** y registro de pruebas. Los controles propios del Challenge #4 (cuadrícula, Rúbrica AST, WASD) se quitaron de la interfaz, pero su código y sus pruebas se conservan. |

## 3. IA utilizada

- **Herramienta:** Claude Code (Anthropic, modelo Claude Opus 5.5), ejecutado en la carpeta del proyecto. Leyó el enunciado y el código del Challenge #4, propuso el diseño, programó, ejecutó las pruebas y redactó este informe con nosotros.
- **Herramienta complementaria:** Codex CLI (OpenAI), usado como segundo agente para generar la versión en Word de este informe a partir de `Informe.md`. `AGENTS.md` guarda los requisitos y la arquitectura para que ambos agentes trabajen con el mismo contexto.
- **Forma de trabajo:** la IA propuso opciones y el equipo decidió. Algunas decisiones del equipo:
  - Usar los logotipos oficiales con un aviso de proyecto académico no afiliado.
  - Publicar el repositorio con un único autor.
  - Priorizar sensores, editor de obstáculos y misión.

### Prompt relevante

Prompt enviado a Claude Code para iniciar el trabajo, con el enunciado adjunto:

> analiza las indicaciones del challengue 5 y revisa si ya se lanzo un repositorio publico en github para que empecemos a trabajar.

Prompt que inició la implementación de sensores, misión e interfaz:

> Bueno ahora continua con la lista de que haceres para ir mejorando el proyecto

Antes de este último, la IA había entregado una tabla de pendientes ordenada según la rúbrica. La lista de requisitos que guía el trabajo está en `AGENTS.md`.

## 4. Ajuste validado por el equipo

**Problema observado.** En la versión inicial, el robot se detiene apenas el sensor de color ve el verde. La pieza queda **48 mm** (sección) y **49 mm** (punta) antes del centro de la plataforma. Entra en la tolerancia de 60 mm, pero por poco.

**Causa.** El sensor de color está 60 mm delante del centro del robot y la pieza sujeta está a 110 mm. Cuando el sensor cruza el borde de la marca verde, que está a 100 mm del centro de la plataforma, la pieza queda 50 mm antes del centro: 100 − (110 − 60) = 50.

**Ajuste.** Después de detectar el verde, el robot avanza 50 mm más a velocidad lenta (`CENTRAR_MM = 50` en `mision_optimizada.py`).

**Validación.** En el escenario original, el desvío total bajó de **97 mm a 5 mm** (1 mm la sección y 4 mm la punta) sin agregar contactos. La comprobación automática está en `tests/verify_simulator.mjs` ("Misión 2/2"). Con el obstáculo en otras posiciones el desvío también bajó: de 99 a 10 mm sin obstáculo y de 97 a 13 mm con el obstáculo más cerca.

**Nuestra explicación.** El robot no «ve» con la pieza, ve con el sensor de color, y el sensor va 50 mm por detrás de la pieza que lleva la garra. Por eso, cuando el sensor apenas toca el borde verde, la pieza todavía no llegó al centro. Al avanzar 50 mm más después de ver el verde, la pieza recorre justo el tramo que le faltaba y queda en el centro de la plataforma. Lo comprobamos ejecutando las dos versiones sobre la misma mesa con el botón *Comparar inicial vs optimizada* del panel PRUEBAS C#5: el desvío pasó de 97 mm a 5 mm, sin contactos, y se repite igual cada vez que se ejecuta.

## 5. Resultados de las pruebas

Todas las pruebas se pueden repetir:

- con los archivos del explorador del simulador (grupo *PRUEBAS DEL ENUNCIADO*), o
- con `node tests/verify_simulator.mjs`, que ejecuta el mismo intérprete en CPython.

### 5.1 Pruebas solicitadas en el enunciado

| Prueba | Cómo se hizo | Resultado observado |
|---|---|---|
| Reconocimiento de una marca de color | `prueba_1_color.py`: avanzar hasta `color.YELLOW`. | Lee `color.BLUE` (3) en la salida y se detiene sobre la marca amarilla, con lectura `color.YELLOW` (7). |
| Reacción al contacto | `prueba_2_contacto.py`: avanzar hasta `force_sensor.pressed(port.F)` y retroceder. | `pressed = True` con 35–40 dN al tocar la sección. El robot se detiene sin atravesarla y retrocede; al separarse, `pressed = False`. |
| Detección de un obstáculo agregado | `distance_sensor.distance(port.D)` desde la salida, sin piezas en la mesa. | Sin obstáculo: **-1**. Con un obstáculo agregado en (900, 500) mm: **648 mm**. |
| Mover el obstáculo y repetir el mismo programa | El mismo programa, con el obstáculo arrastrado a (700, 500) mm. | La lectura cambia a **448 mm**. El panel también se actualiza en vivo mientras se arrastra. Con `prueba_3_distancia.py` (fila 2): obstáculo en (900, 300) mm → lectura inicial **648 mm**; movido a (1200, 300) mm → **948 mm**. En ambos casos el robot frena antes del contacto (a 149 y 146 mm). |
| Obstáculo sólido | `move_for_degrees` largo contra un obstáculo. | El robot se detiene frente a él, registra **1 contacto**, el sensor de fuerza queda presionado y el programa continúa. |
| Instrucción no compatible | `prueba_4_no_admitida.py`: `motor_pair.volar(PAR)`. | *Error en la línea 10: "motor_pair.volar no está admitida por el simulador"*. También se rechaza `import camara`. |
| Control de ciclos prolongados | `prueba_5_ciclo.py`: `while True` sin salida, y un `while True` con `sleep_ms`. | El primero se corta por el límite de **200 000 líneas** y el segundo por el de **300 s simulados**; ambos indican la línea. |

**Corrección durante la revisión final.** Al grabar el video detectamos que los botones *Comparar inicial vs optimizada*, *Exportar CSV* y *Limpiar* del panel PRUEBAS C#5 habían quedado sin manejador desde el rediseño de la interfaz (commit `3b02890`). Se reconectaron en `js/app.js` y se agregó una prueba en `tests/verify_simulator.mjs` que verifica que cada botón con id tenga manejador.

### 5.2 Versión inicial frente a optimizada (mismo escenario)

Escenario original: un obstáculo en (900, 500) mm.

| Versión | Tiempo simulado | Operaciones | Contactos | Errores de alineación | Desvío total |
|---|---:|---:|---:|---:|---:|
| `mision_inicial.py` | 31,96 s | 2/2 | 0 | 0 | 97 mm |
| `mision_optimizada.py` | 18,21 s | 2/2 | 0 | 0 | 5 mm |

La versión optimizada tarda **43 % menos** y alinea las piezas con mucha más precisión. Ajustes aplicados:

- Velocidad alta (450 °/s) en los tramos libres y frenado cuando el ultrasónico ve la pieza a menos de 120 mm.
- Desvío calculado con la distancia medida al obstáculo.
- Centrado de 50 mm sobre la plataforma.
- Salida segura si choca antes de ver el verde.

### 5.3 Robustez al mover el obstáculo

| Obstáculos (centro, mm) | Inicial | Optimizada |
|---|---|---|
| Ninguno | 2/2 · 24,26 s · desvío 99 mm | 2/2 · 14,35 s · desvío 10 mm |
| (740, 500), más cerca de la sección | 2/2 · 31,96 s · desvío 97 mm | 2/2 · 18,23 s · desvío 13 mm |
| (900, 500), original | 2/2 · 31,96 s · desvío 97 mm | 2/2 · 18,21 s · desvío 5 mm |
| (1100, 500), junto a la plataforma | 0/2 · 2 contactos · se detuvo por el límite de 300 s | 0/2 · 0 contactos · 2 errores de alineación |
| (900, 300) y (900, 500), ruta norte bloqueada | 0/2 · 2 contactos · se detuvo por el límite de 300 s | 0/2 · 2 contactos · se detiene a los 7,7 s y avisa |

**Lectura de los resultados.** Ambas versiones resuelven la misión cuando el obstáculo está en el corredor central. Si el obstáculo se pega a la plataforma o bloquea el desvío, ninguna completa la misión, porque el desvío siempre rodea por el norte.

La versión optimizada falla de forma más segura: no agota el tiempo y no acumula choques innecesarios. Una mejora posible es elegir el lado del desvío girando el ultrasónico hacia el norte y el sur antes de rodear.

## 6. Evidencias

- **Retos espaciales (extensión):** con `ejemplos/retos/*.py` en su mapa, todos cumplen sus metas sin contactos:

  | Reto | Tiempo | Desvío total |
  |---|---|---|
  | Luna | 13,3 s | 4 mm |
  | Marte | 18,9 s | 20 mm |
  | Europa | 20,4 s | 19 mm |

  La prueba «Retos espaciales» de `tests/verify_simulator.mjs` lo comprueba.

- **Código fuente y ejecución:** ver `README.md` (instrucciones y lista de llamadas admitidas).
- **Programas de la misión:** `ejemplos/mision_inicial.py` y `ejemplos/mision_optimizada.py`.
- **Pruebas automáticas:** `node tests/verify_simulator.mjs`.
- **Tabla exportable:** panel *PRUEBAS C#5* → *Exportar CSV*.
- **Video de demostración** (2 min 34 s): _[pegar aquí el enlace de Google Drive]_. Escenas:
  1. Presentación de la interfaz: editor, mesa, zona de salida, piezas y plataforma.
  2. Ingreso de código: archivo nuevo y autocompletado de `force_sensor.`.
  3. Configuración de un obstáculo: se agrega, se arrastra frente al robot (la distancia D cambia de 298 a 88 y 68 mm) y se elimina con clic derecho.
  4. Los tres sensores: `prueba_2_contacto.py` y `prueba_1_color.py` (color azul → blanco → amarillo, distancia hasta -1, contacto con la sección).
  5. Instrucción no compatible (`motor_pair.volar`, línea 10) y ciclo infinito cortado en 200 000 líneas.
  6. Misión autónoma optimizada con seguimiento línea a línea: 2/2 operaciones en 18,2 s, sin contactos.
  7. Comparación inicial vs optimizada en el panel PRUEBAS C#5: 31,96 s / 97 mm frente a 18,21 s / 5 mm.
