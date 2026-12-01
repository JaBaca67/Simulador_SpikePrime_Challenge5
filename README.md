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

Abre **http://localhost:8080**. El simulador inicia en el escenario **Cohete C#5** con la misión inicial cargada.

> Usa el servidor local. Las misiones se leen desde `ejemplos/*.py`, y el navegador no permite esa lectura si abres `index.html` con doble clic.

Pruebas automáticas (requieren Node.js 18 o superior y Python 3 en el PATH):

```bash
node tests/verify_simulator.mjs
```

## 2. Cómo usarlo

1. **Escenario.** Pestaña **Cohete C#5**. La mesa mide 1600 × 1000 mm y la regla está en milímetros. Contiene:
   - **Zona de salida:** azul.
   - **Sección del cohete:** sobre la marca amarilla.
   - **Punta:** sobre la marca roja.
   - **Plataforma de ensamblaje:** verde.
   - **Obstáculos:** bloques de 160 mm.
2. **Configurar obstáculos (antes de ejecutar).** Usa la barra **OBSTÁCULOS** bajo la mesa:
   - **Mover:** arrastra un obstáculo. Se ajusta en pasos de 20 mm y muestra su posición en mm.
   - **Agregar:** haz clic en un lugar libre de la mesa.
   - **Eliminar:** haz clic sobre el obstáculo, o clic derecho en cualquier modo.
   - **Mapa original:** restaura los obstáculos iniciales.

   Mientras arrastras, el panel de sensores se actualiza en vivo. No se permite tapar la zona de salida.
3. **Programa.** Escribe o pega código en el editor, o elige una plantilla y pulsa **Cargar**. Plantillas disponibles:
   - Misión inicial y misión optimizada.
   - Prueba 1 · Marca de color.
   - Prueba 2 · Contacto.
   - Prueba 3 · Obstáculo ultrasónico.
   - Prueba 4 · Instrucción no admitida.
   - Prueba 5 · Ciclo infinito.
4. **Ejecutar / Detener / Reiniciar.**
   - **Ejecutar** (o `Ctrl+Enter`) valida y simula el programa, y luego reproduce el recorrido resaltando cada línea.
   - **Detener** interrumpe la reproducción y deja el robot donde está.
   - **Reiniciar** vuelve el robot a la salida **conservando los obstáculos**, para repetir la prueba con la misma configuración.
5. **Lecturas en vivo.** La franja superior muestra:
   - La posición en mm y el rumbo.
   - El tiempo simulado.
   - El color (puerto E).
   - La fuerza (puerto F).
   - La distancia (puerto D).
   - Las operaciones logradas.

   En la mesa, el haz azul es el ultrasónico, el émbolo frontal se pone rojo al presionarse y el anillo del sensor de color toma el color detectado.
6. **Resultado.** Al terminar se muestran el **tiempo simulado**, las **operaciones logradas (n/2)**, los contactos con obstáculos y los errores de alineación. La pestaña **Bitácora** lista cada acción con su línea, posición en mm y tiempo.
7. **Pruebas C#5.** Cada ejecución en el escenario del cohete se registra con los obstáculos usados. **Comparar inicial vs optimizada** ejecuta ambas versiones en el escenario actual. **Exportar CSV** descarga la tabla.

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

Resultados en el escenario original (un obstáculo en 900, 500 mm), obtenidos con `node tests/verify_simulator.mjs` y con el botón **Comparar inicial vs optimizada**:

| Versión | Tiempo simulado | Operaciones | Contactos | Errores de alineación | Desvío total |
|---|---:|---:|---:|---:|---:|
| Inicial | 31.96 s | 2/2 | 0 | 0 | 97 mm |
| Optimizada | 18.21 s | 2/2 | 0 | 0 | 5 mm |

Las pruebas con el obstáculo en otras posiciones están en el informe.

## 6. Estructura

```text
index.html                 Interfaz (punto de entrada)
styles.css                 Estilos
js/scenarios.js            Escenarios (incluye "cohete") y programas de ejemplo
js/python-engine.js        Intérprete: Pyodide + módulos SPIKE simulados, sensores, tiempo y límites
js/physics.js              Animación, estado visual y réplica JS de los sensores (lecturas en vivo)
js/renderer.js             Vista 2D: mesa, robot SPIKE, sensores, piezas y editor
js/simulator-core.js       Modelo de mapa y estado heredado del Challenge #4 (modo Rúbrica AST)
js/app.js                  Editor, controles, editor de obstáculos y registro de pruebas
ejemplos/                  Misión inicial y optimizada
tests/verify_simulator.mjs Pruebas automáticas (Challenge #4 y #5)
Documentación/             Enunciados, contexto del Challenge #4 e informe
```

## 7. Funciones conservadas del Challenge #4

Siguen disponibles:

- Los escenarios de cuadrícula (Oficial 5×5, Escombros, Modular y Personalizado).
- El modo **Rúbrica AST** con los 7 casos oficiales, en la pestaña *Pruebas Challenge #4*.
- La teleoperación con WASD.
- El modo de pantalla completa.

Las pruebas automáticas siguen verificando esos casos.
