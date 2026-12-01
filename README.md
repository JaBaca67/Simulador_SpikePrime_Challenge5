<p align="center"><img src="assets/marca/lego-education-spike.png" alt="LEGO Education SPIKE" height="150"></p>

# Simulador SPIKE Prime · Challenge #5: Ensamblaje autónomo del cohete

> **Proyecto académico no oficial** (Fundamentos de Robótica). No está afiliado, patrocinado ni respaldado por LEGO Group. LEGO, LEGO Education y SPIKE son marcas registradas de LEGO Group; los logotipos se usan solo con fines educativos de identificación.

Simulador web de LEGO SPIKE Prime hecho con **HTML, CSS y JavaScript**. Ejecuta **Python 3 real en el navegador con Pyodide** y usa la sintaxis de la **API de SPIKE App 3** (`async def main()` + `runloop.run(main())`). El robot tiene dos motores de tracción, una garra y tres sensores: color, fuerza y ultrasónico. La misión consiste en integrar una sección del cohete en la plataforma y colocar la punta encima, en una mesa con obstáculos que se editan con el mouse.

Este proyecto parte del simulador del Challenge #4 (repositorio `Simulador_SpikePrime_IntRobotica`, commit `4c85764`). El primer commit de este repositorio (`51be69c`) es una copia exacta de ese commit. Lo que se conservó y lo que se adaptó está en [`Documentación/Informe.md`](Documentación/Informe.md).

---

## 1. Cómo ejecutarlo

Requisitos: un navegador moderno, **Python 3** (solo para el servidor local) y **conexión a internet** la primera vez, para descargar Pyodide desde jsDelivr.

```bash
cd Simulador_SpikePrime_Challenge5
python -m http.server 8080
```

Abre **http://localhost:8080**. El simulador abre `mision_inicial.py` en el editor y la mesa oficial del Challenge #5 (**Tierra · Plataforma de lanzamiento**).

> Usa el servidor local. Las misiones se leen desde `ejemplos/*.py`, y el navegador no permite esa lectura si abres `index.html` con doble clic.

Pruebas automáticas (requieren Node.js 18 o superior y Python 3 en el PATH):

```bash
node tests/verify_simulator.mjs
```

## 2. Cómo usarlo

La interfaz imita a **Visual Studio Code**: barra de actividad a la izquierda, explorador de archivos, editor con pestañas, panel del simulador a la derecha, panel inferior y barra de estado. Los bordes entre paneles se pueden arrastrar para cambiar su tamaño.

1. **Explorador (ícono de archivo).** Contiene:
   - **MISIONES:** `mision_inicial.py` y `mision_optimizada.py`, leídos de `ejemplos/`.
   - **PRUEBAS DEL ENUNCIADO:** cinco programas.
     - `prueba_1_color.py`: marca de color.
     - `prueba_2_contacto.py`: contacto.
     - `prueba_3_distancia.py`: obstáculo ultrasónico.
     - `prueba_4_no_admitida.py`: instrucción no compatible.
     - `prueba_5_ciclo.py`: ciclo infinito.
   - **RETOS ESPACIALES:** `solucion_luna.py`, `solucion_marte.py` y `solucion_europa.py` (en `ejemplos/retos/`). Al abrir una, el simulador carga su mapa.
   - **MI CÓDIGO:** con el botón **+** se crean archivos propios con la estructura SPIKE ya escrita.

   Los cambios se guardan en el navegador.
2. **Editor (Monaco, el mismo de VS Code).**
   - **Autocompletado:** al escribir `motor_pair.`, `force_sensor.`, `color.`… aparecen las funciones admitidas con su explicación en español. También se sugieren las variables y funciones de tu programa y fragmentos como «hasta tocar (fuerza)», «hasta color» o «girar 90° derecha».
   - **Ayudas:** al pasar el mouse sobre una función se muestra su documentación; al abrir paréntesis, la firma con el parámetro actual.
   - **Pestaña PROBLEMAS (antes de ejecutar):** avisa de llamadas que no existen (por ejemplo `motor_pair.volar`) y de movimientos sin `await`.
   - Sin ligaduras tipográficas: `!=` se ve como `!=`, no como `≠`.
3. **Mapas y retos espaciales (ícono de mapa).** El selector de la cabecera del simulador y la vista lateral muestran cuatro mapas con las mismas reglas del Challenge #5:

   | Mapa | Dificultad | Mesa | Metas del reto |
   |---|---|---|---|
   | **Tierra · Plataforma de lanzamiento** (oficial del Challenge #5) | ★ | 1600 × 1000 mm | 2 operaciones, sin contactos, ≤ 25 s |
   | **Luna · Mar de la Tranquilidad** | ★ | 1600 × 1000 mm | 2 operaciones, sin contactos, ≤ 20 s |
   | **Marte · Cráter Jezero** | ★★ | 1800 × 1200 mm | 2 operaciones, sin contactos, desvío ≤ 60 mm |
   | **Europa · Llanura de hielo** | ★★★ | 2000 × 1200 mm | 2 operaciones, sin contactos, desvío ≤ 30 mm, ≤ 30 s |

   Todos tienen:
   - zona de salida azul;
   - sección sobre la marca amarilla;
   - punta sobre la marca roja;
   - plataforma verde;
   - obstáculos sólidos de 160 mm.

   Cambia el entorno: estrellas, textura del tapete y obstáculos con forma de roca o de bloque de hielo. El tapete sigue leyéndose blanco para el sensor de color. Al terminar una ejecución, la tarjeta del reto marca cada meta con ✔ o ✗ y la terminal muestra el resumen. Cada reto tiene una solución de referencia verificada en las pruebas automáticas.

   **Editar el mapa** (herramientas en la cabecera del simulador o en la vista lateral):
   - **Mover:** arrastra un obstáculo, la **sección**, la **punta**, la **plataforma** o la **salida**. Cada pieza arrastra su marca de color. Se ajusta cada 20 mm (la salida, por celdas) y muestra la posición en mm.
   - **Agregar:** clic en un lugar libre de la mesa.
   - **Eliminar:** clic sobre el obstáculo, o clic derecho en cualquier modo.
   - **Teclado:** con un elemento seleccionado, las flechas lo mueven 20 mm y **Supr** elimina un obstáculo.
   - Nada puede quedar encima de otra cosa: un obstáculo no puede tapar la salida, las piezas ni la plataforma, y si una posición no es válida se explica por qué.
   - **Mapa original** restaura la distribución; **Guardar como mapa propio** guarda la mesa editada en este navegador (aparece como «Mi mapa N» y se puede borrar).
   - Mientras arrastras, las lecturas de los sensores se actualizan en vivo. **Reiniciar** conserva la configuración para repetir la prueba.
4. **Robot (ícono de robot).** Abre `armado_robot.3d`, un **visor 3D del robot pieza a pieza** en 9 pasos:
   1. Chasis.
   2. Motores A/B.
   3. Ruedas.
   4. Hub.
   5. Garra C.
   6. Ultrasónico D.
   7. Color E.
   8. Fuerza F.
   9. Robot completo.

   Las piezas imitan el sistema LEGO Technic: vigas con agujeros cada 8 mm, pines, motores blancos con rotor en cruz, llantas de 6 rayos, hub amarillo con matriz 5×5 y anillo de luz, y garra de vigas magenta. Cada pieza nueva cae y encaja resaltada, con su cable al puerto, una explicación y un ejemplo de código.

   Con el robot completo aparecen **8 puntos numerados**: hub, motores A y B, garra C, sensores D, E y F, y ruedas. Al hacer clic en un punto o en la pieza:
   - se acerca la cámara;
   - se ve qué hace la pieza, su puerto y sus llamadas Python;
   - en los sensores, se ve **la lectura en vivo del simulador**;
   - **▶ Probar** la anima: avanzar o girar las ruedas, cerrar y abrir la garra, emitir un pulso ultrasónico, leer colores, presionar el botón de fuerza o encender la matriz.

   **Vista explosionada** separa las piezas para ver cómo se unen. Es un modelo propio y simplificado con las mismas medidas que usa el simulador; para armar el robot real se enlazan las instrucciones oficiales de LEGO Education.
5. **Referencia (ícono de libro).** Lista buscable de toda la API admitida; un clic inserta la llamada en el editor.
6. **Ejecutar / Detener / Paso / Reiniciar** (barra de título).
   - **Ejecutar** (`Ctrl+Enter`) corre el archivo abierto y reproduce el recorrido **siguiendo el código línea a línea**, sincronizado con el tiempo simulado:
     - ▶ amarillo: la línea que se está ejecutando; las dos anteriores quedan marcadas con una estela tenue.
     - ↳ azul: dentro de una función auxiliar, la línea de `main` que la llamó. Así se sabe en qué paso de `main` va el robot.
     - Al final de la línea aparecen los valores de las variables que usa (por ejemplo `distancia = 371`).
     - Bajo el editor, el panel de seguimiento muestra la pila de llamadas (`main lín. 59 › avanzar_hasta_tocar · línea 33`), el tiempo simulado, el código de la línea y las variables (locales y globales; la que acaba de cambiar se resalta).
     - Los `print` aparecen en la terminal en el momento en que se ejecuta su línea.
   - **Línea a línea** (interruptor): cuando está activo, la reproducción se detiene un instante en cada línea que no consume tiempo (asignaciones, `if`, `print`) para poder leerla. Los ciclos de sondeo de sensores no se detienen en cada vuelta.
   - **Detener** interrumpe la reproducción.
   - **Paso** ejecuta el programa de a una línea: cada clic avanza a la siguiente línea; si la línea mueve el robot, el movimiento se reproduce hasta la línea siguiente. **Ejecutar** continúa sin pausas.
   - **Reiniciar** vuelve el robot a la salida **conservando los obstáculos**, para repetir la prueba con la misma configuración.
   - **Vel.** cambia la velocidad de reproducción (también durante la ejecución).
   - **Pantalla completa** (cabecera del simulador): mesa grande con el código y el seguimiento al lado; el resultado se muestra sobre la mesa. Se sale con **Esc** o con **Salir**. Pensado para presentar y grabar el video.
   - Mientras se ejecuta, el editor queda en solo lectura para que las líneas resaltadas correspondan al código ejecutado.
   - Si hay muchas pestañas abiertas, se desplazan con la rueda del mouse; un degradado indica que hay más.
7. **Lecturas en vivo.** Seis tarjetas sobre la mesa:
   - posición en mm y rumbo;
   - tiempo simulado;
   - operaciones logradas;
   - color (E);
   - fuerza (F);
   - distancia (D).

   En la mesa, el haz azul es el ultrasónico con su lectura, el émbolo frontal se pone rojo al presionarse y el anillo del sensor de color toma el color detectado.
8. **Panel inferior.**
   - **TERMINAL:** la salida de `print`, el resultado con el tiempo simulado y las operaciones logradas (n/2), y los errores con su línea.
   - **PROBLEMAS:** clic para ir a la línea.
   - **BITÁCORA:** cada acción con línea, posición en mm y tiempo.
   - **PRUEBAS C#5:** registro de ejecuciones con los obstáculos usados, **Comparar inicial vs optimizada** y **Exportar CSV**.

## 3. Robot virtual y puertos

| Puerto | Dispositivo | Ubicación en el robot (desde el centro) |
|---|---|---|
| A | Motor grande izquierdo (tracción) | Lado izquierdo, rueda de 56 mm |
| B | Motor grande derecho (tracción) | Lado derecho |
| C | Motor mediano de la garra | Frente; mordazas a 110 mm del centro |
| D | Sensor ultrasónico (distancia) | Frente, 72 mm adelante |
| E | Sensor de color (mira al piso) | Frente, 60 mm adelante |
| F | Sensor de fuerza (tacto) | Punta frontal, 84 mm adelante |

Constantes físicas: 360° de rueda equivalen a 176 mm de avance. Con `move_tank_for_degrees(PAR, 180, v, -v)` el robot gira 90° en el sitio.

## 4. Llamadas Python admitidas

El simulador admite el **subconjunto** de la API de SPIKE App 3 descrito abajo. Lo demás de Python también funciona: variables, `if/elif/else`, `while`, `for`, funciones, `async def`/`await`, listas, diccionarios, `print` y `import math`. Cualquier llamada de SPIKE que no aparezca en esta lista **se rechaza indicando la línea**, por ejemplo: `Llamada no admitida: motor_pair.volar no está admitida por el simulador`.

### Estructura

```python
from hub import port, light_matrix
import motor, motor_pair, runloop
import color, color_sensor, distance_sensor, force_sensor

async def main():
    motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)
    ...

runloop.run(main())
```

### Módulos y funciones

| Módulo | Llamadas | Notas |
|---|---|---|
| `hub` | `port.A … port.F`, `light_matrix.write(txt)`, `light_matrix.show_image(img)`, `light_matrix.clear()`, `motion_sensor.tilt_angles()`, `motion_sensor.reset_yaw(ang)`, `sound.beep(f, ms)` | `tilt_angles()` devuelve décimas de grado (yaw, 0, 0). |
| `runloop` | `run(main())`, `await sleep_ms(ms)`, `await until(funcion)` | `sleep_ms` avanza el tiempo simulado. |
| `motor_pair` | `pair(par, izq, der)`, `move(par, steering, velocity=)`, `move_tank(par, vi, vd)`, `stop(par)`, `await move_for_degrees(par, grados, steering, velocity=)`, `await move_for_time(par, ms, steering, velocity=)`, `await move_tank_for_degrees(par, grados, vi, vd)`, `await move_tank_for_time(par, vi, vd, ms)` | Velocidades en °/s. `move` y `move_tank` son continuos hasta `stop`. `steering` va de -100 a 100. |
| `motor` | `await run_for_degrees(p, grados, vel)`, `await run_for_time(p, ms, vel)`, `await run_to_absolute_position(p, pos, vel)`, `run(p, vel)`, `stop(p)`, `relative_position(p)`, `reset_relative_position(p, pos)`, `absolute_position(p)`, `velocity(p)` | En el puerto C mueve la garra: un ángulo positivo la cierra y uno negativo la abre. |
| `force_sensor` | `pressed(p)`, `force(p)`, `raw(p)` | `force` en **decinewtons (0–100)**. Se activa cuando un objeto sólido toca la punta frontal. |
| `distance_sensor` | `distance(p)` | En **milímetros**. Devuelve **-1** cuando no hay lectura válida (ver abajo). |
| `color_sensor` | `color(p)`, `reflection(p)`, `rgbi(p)` | `color` devuelve una constante del módulo `color`. |
| `color` | `BLACK 0, MAGENTA 1, VIOLET 2, BLUE 3, AZURE 4, TURQUOISE 5, GREEN 6, YELLOW 7, ORANGE 8, RED 9, WHITE 10, UNKNOWN -1` | El tapete se lee `WHITE`. Fuera de la mesa se lee `BLACK`. |

También se acepta la **API clásica** `from spike import PrimeHub, MotorPair, Motor, DistanceSensor, ColorSensor, ForceSensor`, heredada del Challenge #4. Incluye `MotorPair.start/stop`, `ForceSensor.is_pressed()` y `get_force_newton()`, y `DistanceSensor.get_distance_cm()`, que devuelve `None` sin lectura. Recomendamos la API App 3 por ser la principal del Challenge #5.

### Ausencia de lectura del ultrasónico

`distance_sensor.distance(port.D)` mide en línea recta desde el sensor hasta el primer obstáculo o pieza del cohete. Devuelve **-1** cuando:

- no hay nada al frente;
- el objeto está a **más de 2000 mm**;
- el objeto está a **menos de 40 mm**, demasiado cerca para el eco.

Los bordes de la mesa son bajos y el haz no los detecta, como en una mesa WRO. Por eso un programa debe comprobar `d != -1` antes de comparar distancias.

### Reglas de la simulación

- **Obstáculos sólidos:** si el robot los toca, se detiene sin atravesarlos y suma un **contacto**. El programa continúa, y el sensor de fuerza queda presionado si el contacto fue frontal.
- **Garra:** al cerrarse sujeta la pieza que tenga entre las mordazas.
- **Plataforma:** al abrir la garra sobre la plataforma, la pieza cuenta si queda a **60 mm o menos** de su centro. Fuera de esa tolerancia, o si se pone la punta sin la sección debajo, se registra un **error de alineación**.
- **Operaciones:** 1) sección integrada; 2) punta colocada sobre la sección.
- **Límites:** **200 000 líneas ejecutadas** y **300 s de tiempo simulado**. Un ciclo sin salida se detiene con un mensaje y la línea donde estaba. Cada lectura de sensor consume 10 ms simulados mientras los motores están en marcha.
- Las órdenes bloqueantes (`await …for_degrees`, garra) detienen un `move` continuo que estuviera activo.

## 5. Misión y optimización

- [`ejemplos/mision_inicial.py`](ejemplos/mision_inicial.py) usa los tres sensores:
  - **Fuerza:** avanza hasta tocar la sección.
  - **Ultrasónico:** decide si rodea el obstáculo.
  - **Color:** se detiene al ver el verde.
- [`ejemplos/mision_optimizada.py`](ejemplos/mision_optimizada.py) es la misma estrategia con tres ajustes:
  - Velocidad alta, con frenado cuando el ultrasónico ve la pieza cerca.
  - Desvío calculado con la distancia medida.
  - Avance de 50 mm tras ver el verde para centrar la pieza.

  Además, se detiene si choca antes de llegar a la plataforma.

Resultados en el escenario original (un obstáculo en 900, 500 mm), obtenidos con `node tests/verify_simulator.mjs` y con el botón **Comparar inicial vs optimizada** (panel PRUEBAS C#5):

| Versión | Tiempo simulado | Operaciones | Contactos | Errores de alineación | Desvío total |
|---|---:|---:|---:|---:|---:|
| Inicial | 31.96 s | 2/2 | 0 | 0 | 97 mm |
| Optimizada | 18.21 s | 2/2 | 0 | 0 | 5 mm |

Las pruebas con el obstáculo en otras posiciones están en el informe.

## 6. Estructura

```text
index.html                 Interfaz estilo VS Code (punto de entrada)
styles.css                 Estilos (tema Dark Modern)
js/app.js                  Explorador, pestañas, terminal, problemas, editor de obstáculos y registro de pruebas
js/editor.js               Editor Monaco: autocompletado, ayudas, firma y avisos SPIKE (con respaldo sin internet)
js/spike-api.js            Catálogo de la API SPIKE admitida (alimenta el autocompletado y la Referencia)
js/robot-builder.js        Visor 3D de armado del robot (three.js)
js/python-engine.js        Intérprete: Pyodide + módulos SPIKE simulados, sensores, tiempo y límites
js/physics.js              Animación, estado visual y réplica JS de los sensores (lecturas en vivo)
js/renderer.js             Vista 2D: mesa, robot SPIKE, sensores, piezas y editor de obstáculos
js/scenarios.js            Mapas (Tierra oficial, Luna, Marte, Europa) con sus retos, programas de prueba y escenarios del Challenge #4
js/simulator-core.js       Modelo de mapa y estado heredado del Challenge #4
ejemplos/                  Misión inicial y optimizada
ejemplos/retos/            Soluciones de referencia de los retos Luna, Marte y Europa
tests/verify_simulator.mjs Pruebas automáticas (Challenge #4 y #5)
Documentación/             Enunciados, contexto del Challenge #4 e informe
```

Dependencias externas (CDN, requieren internet la primera vez): Pyodide 0.26.4, Monaco Editor 0.52.2 y three.js 0.160.0.

## 7. Qué pasó con el Challenge #4

La interfaz del Challenge #5 ya no muestra los escenarios de cuadrícula, el modo Rúbrica AST ni la teleoperación WASD. Su código **se conserva** en el motor (`simulator-core.js`, validador AST en `python-engine.js`, escenarios en `scenarios.js`). Las pruebas automáticas siguen verificando los 7 casos oficiales y los programas del Challenge #4, como evidencia de los elementos reutilizados.
