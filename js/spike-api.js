(function (root) {
  'use strict';

  // Catálogo de la API SPIKE App 3 admitida por el simulador.
  // Lo usan el autocompletado y las ayudas del editor, la vista "Referencia" y las pruebas
  // (que comprueban que cada función documentada existe en el intérprete Python).
  // snippet: sintaxis de fragmentos de Monaco (${1:texto} = marcador editable).
  const SPIKE_API = {
    motor_pair: {
      doc: 'Par de motores de tracción (A izquierdo, B derecho). Primero hay que emparejarlos con pair().',
      members: {
        PAIR_1: { kind: 'const', doc: 'Identificador del par 1.' },
        PAIR_2: { kind: 'const', doc: 'Identificador del par 2.' },
        PAIR_3: { kind: 'const', doc: 'Identificador del par 3.' },
        pair: {
          sig: 'pair(pair, left_motor, right_motor)',
          doc: 'Empareja dos motores para moverlos juntos.',
          snippet: 'pair(${1:motor_pair.PAIR_1}, ${2:port.A}, ${3:port.B})'
        },
        move: {
          sig: 'move(pair, steering, velocity=360)',
          doc: 'Arranca los motores y los deja girando hasta stop(). steering de -100 a 100 (0 = recto). velocity en °/s.',
          snippet: 'move(${1:PAR}, ${2:0}, velocity=${3:300})'
        },
        move_tank: {
          sig: 'move_tank(pair, left_velocity, right_velocity)',
          doc: 'Arranca cada rueda con su propia velocidad (°/s) hasta stop().',
          snippet: 'move_tank(${1:PAR}, ${2:300}, ${3:300})'
        },
        stop: {
          sig: 'stop(pair)',
          doc: 'Detiene el par de motores.',
          snippet: 'stop(${1:PAR})'
        },
        move_for_degrees: {
          sig: 'await move_for_degrees(pair, degrees, steering, velocity=360)',
          doc: 'Avanza girando las ruedas los grados indicados. 409° ≈ 200 mm (rueda de 56 mm). Usar con await.',
          snippet: 'move_for_degrees(${1:PAR}, ${2:409}, ${3:0}, velocity=${4:300})',
          awaitable: true
        },
        move_for_time: {
          sig: 'await move_for_time(pair, duration_ms, steering, velocity=360)',
          doc: 'Avanza durante un tiempo en milisegundos. Usar con await.',
          snippet: 'move_for_time(${1:PAR}, ${2:1000}, ${3:0}, velocity=${4:300})',
          awaitable: true
        },
        move_tank_for_degrees: {
          sig: 'await move_tank_for_degrees(pair, degrees, left_velocity, right_velocity)',
          doc: 'Mueve cada rueda con su velocidad. Con 180° y velocidades opuestas el robot gira 90° en el sitio.',
          snippet: 'move_tank_for_degrees(${1:PAR}, ${2:180}, ${3:250}, ${4:-250})',
          awaitable: true
        },
        move_tank_for_time: {
          sig: 'await move_tank_for_time(pair, left_velocity, right_velocity, duration_ms)',
          doc: 'Mueve cada rueda con su velocidad durante un tiempo en milisegundos.',
          snippet: 'move_tank_for_time(${1:PAR}, ${2:300}, ${3:300}, ${4:1000})',
          awaitable: true
        }
      }
    },
    motor: {
      doc: 'Motores individuales. En el puerto C está la garra: grados positivos la cierran, negativos la abren.',
      members: {
        run_for_degrees: {
          sig: 'await run_for_degrees(port, degrees, velocity)',
          doc: 'Gira el motor los grados indicados. En port.C: 90 cierra la garra, -90 la abre.',
          snippet: 'run_for_degrees(${1:port.C}, ${2:90}, ${3:300})',
          awaitable: true
        },
        run_for_time: {
          sig: 'await run_for_time(port, duration_ms, velocity)',
          doc: 'Gira el motor durante un tiempo en milisegundos.',
          snippet: 'run_for_time(${1:port.C}, ${2:500}, ${3:300})',
          awaitable: true
        },
        run_to_absolute_position: {
          sig: 'await run_to_absolute_position(port, position, velocity)',
          doc: 'Lleva el motor a una posición absoluta en grados.',
          snippet: 'run_to_absolute_position(${1:port.C}, ${2:0}, ${3:300})',
          awaitable: true
        },
        run: {
          sig: 'run(port, velocity)',
          doc: 'Arranca el motor a una velocidad (°/s) hasta stop().',
          snippet: 'run(${1:port.A}, ${2:300})'
        },
        stop: { sig: 'stop(port)', doc: 'Detiene el motor.', snippet: 'stop(${1:port.A})' },
        relative_position: {
          sig: 'relative_position(port) -> int',
          doc: 'Grados girados desde el último reinicio.',
          snippet: 'relative_position(${1:port.A})'
        },
        reset_relative_position: {
          sig: 'reset_relative_position(port, position)',
          doc: 'Reinicia el contador de grados.',
          snippet: 'reset_relative_position(${1:port.A}, ${2:0})'
        },
        absolute_position: {
          sig: 'absolute_position(port) -> int',
          doc: 'Posición absoluta del eje (-180 a 179).',
          snippet: 'absolute_position(${1:port.A})'
        },
        velocity: { sig: 'velocity(port) -> int', doc: 'Velocidad actual en °/s.', snippet: 'velocity(${1:port.A})' }
      }
    },
    force_sensor: {
      doc: 'Sensor de fuerza (tacto), puerto F. Se presiona cuando un objeto sólido toca la punta frontal del robot.',
      members: {
        pressed: {
          sig: 'pressed(port) -> bool',
          doc: 'True si el sensor está presionado.',
          snippet: 'pressed(${1:port.F})'
        },
        force: {
          sig: 'force(port) -> int',
          doc: 'Fuerza en decinewtons (0 a 100). 0 si no hay contacto.',
          snippet: 'force(${1:port.F})'
        },
        raw: { sig: 'raw(port) -> int', doc: 'Lectura cruda del sensor.', snippet: 'raw(${1:port.F})' }
      }
    },
    distance_sensor: {
      doc: 'Sensor ultrasónico, puerto D. Mide hacia el frente en milímetros.',
      members: {
        distance: {
          sig: 'distance(port) -> int',
          doc: 'Distancia en mm al primer objeto al frente. Devuelve -1 si no hay lectura válida (nada al frente, más de 2000 mm o menos de 40 mm).',
          snippet: 'distance(${1:port.D})'
        }
      }
    },
    color_sensor: {
      doc: 'Sensor de color, puerto E. Mira al piso, 60 mm delante del centro del robot.',
      members: {
        color: {
          sig: 'color(port) -> int',
          doc: 'Color de la marca bajo el sensor, como constante del módulo color (color.GREEN, color.RED…).',
          snippet: 'color(${1:port.E})'
        },
        reflection: {
          sig: 'reflection(port) -> int',
          doc: 'Luz reflejada de 0 (negro) a 100 (blanco).',
          snippet: 'reflection(${1:port.E})'
        },
        rgbi: { sig: 'rgbi(port) -> tuple', doc: 'Tupla (rojo, verde, azul, intensidad).', snippet: 'rgbi(${1:port.E})' }
      }
    },
    color: {
      doc: 'Constantes de color que devuelve color_sensor.color().',
      members: {
        BLACK: { kind: 'const', doc: '0 · negro (también fuera de la mesa)' },
        MAGENTA: { kind: 'const', doc: '1 · magenta' },
        VIOLET: { kind: 'const', doc: '2 · violeta' },
        BLUE: { kind: 'const', doc: '3 · azul (zona de salida)' },
        AZURE: { kind: 'const', doc: '4 · celeste' },
        TURQUOISE: { kind: 'const', doc: '5 · turquesa' },
        GREEN: { kind: 'const', doc: '6 · verde (plataforma de ensamblaje)' },
        YELLOW: { kind: 'const', doc: '7 · amarillo (marca de la sección)' },
        ORANGE: { kind: 'const', doc: '8 · naranja' },
        RED: { kind: 'const', doc: '9 · rojo (marca de la punta)' },
        WHITE: { kind: 'const', doc: '10 · blanco (tapete)' },
        UNKNOWN: { kind: 'const', doc: '-1 · desconocido' }
      }
    },
    runloop: {
      doc: 'Ejecuta el programa asíncrono y controla las esperas.',
      members: {
        run: { sig: 'run(main())', doc: 'Ejecuta la corrutina principal. Va al final del programa.', snippet: 'run(${1:main()})' },
        sleep_ms: {
          sig: 'await sleep_ms(ms)',
          doc: 'Espera los milisegundos indicados (avanza el tiempo simulado). Úsala dentro de los ciclos.',
          snippet: 'sleep_ms(${1:10})',
          awaitable: true
        },
        until: {
          sig: 'await until(function)',
          doc: 'Espera hasta que la función devuelva True.',
          snippet: 'until(lambda: ${1:force_sensor.pressed(port.F)})',
          awaitable: true
        }
      }
    },
    port: {
      doc: 'Puertos del hub: A y B motores, C garra, D ultrasónico, E color, F fuerza.',
      members: {
        A: { kind: 'const', doc: 'Motor grande izquierdo' },
        B: { kind: 'const', doc: 'Motor grande derecho' },
        C: { kind: 'const', doc: 'Motor mediano de la garra' },
        D: { kind: 'const', doc: 'Sensor ultrasónico (distancia)' },
        E: { kind: 'const', doc: 'Sensor de color' },
        F: { kind: 'const', doc: 'Sensor de fuerza' }
      }
    },
    light_matrix: {
      doc: 'Matriz de luces 5×5 del hub.',
      members: {
        write: { sig: 'write(text)', doc: 'Muestra un texto en la matriz.', snippet: 'write(${1:"OK"})' },
        show_image: { sig: 'show_image(image)', doc: 'Muestra una imagen.', snippet: 'show_image(${1:1})' },
        clear: { sig: 'clear()', doc: 'Apaga la matriz.', snippet: 'clear()' }
      }
    },
    motion_sensor: {
      doc: 'Giroscopio del hub.',
      members: {
        tilt_angles: {
          sig: 'tilt_angles() -> tuple',
          doc: '(yaw, pitch, roll) en décimas de grado.',
          snippet: 'tilt_angles()'
        },
        reset_yaw: { sig: 'reset_yaw(angle)', doc: 'Reinicia el rumbo (yaw).', snippet: 'reset_yaw(${1:0})' }
      }
    },
    sound: {
      doc: 'Sonido del hub.',
      members: {
        beep: { sig: 'await beep(freq, duration_ms)', doc: 'Emite un pitido.', snippet: 'beep(${1:440}, ${2:200})', awaitable: true }
      }
    }
  };

  // Imports reconocidos: "from hub import port, light_matrix" e "import motor_pair, ..."
  const HUB_SUBMODULES = ['port', 'light_matrix', 'motion_sensor', 'sound'];
  const TOP_MODULES = ['hub', 'motor', 'motor_pair', 'runloop', 'color', 'color_sensor', 'distance_sensor', 'force_sensor'];

  // Fragmentos de código frecuentes para aprender
  const SNIPPETS = [
    {
      label: 'programa SPIKE',
      doc: 'Estructura completa de un programa SPIKE App 3.',
      body: [
        'from hub import port, light_matrix',
        'import motor, motor_pair, runloop',
        'import color, color_sensor, distance_sensor, force_sensor',
        '',
        'PAR = motor_pair.PAIR_1',
        '',
        '',
        'async def main():',
        '    motor_pair.pair(PAR, port.A, port.B)',
        '    ${0}',
        '',
        '',
        'runloop.run(main())'
      ].join('\n')
    },
    {
      label: 'hasta tocar (fuerza)',
      doc: 'Avanza hasta que el sensor de fuerza se presiona.',
      body: [
        'motor_pair.move(PAR, 0, velocity=${1:250})',
        'while not force_sensor.pressed(port.F):',
        '    await runloop.sleep_ms(10)',
        'motor_pair.stop(PAR)'
      ].join('\n')
    },
    {
      label: 'hasta color',
      doc: 'Avanza hasta que el sensor de color ve un color.',
      body: [
        'motor_pair.move(PAR, 0, velocity=${1:250})',
        'while color_sensor.color(port.E) != color.${2:GREEN}:',
        '    await runloop.sleep_ms(10)',
        'motor_pair.stop(PAR)'
      ].join('\n')
    },
    {
      label: 'frenar ante obstáculo (distancia)',
      doc: 'Avanza y se detiene antes de tocar un obstáculo. Recuerda que -1 = sin lectura.',
      body: [
        'motor_pair.move(PAR, 0, velocity=${1:300})',
        'while True:',
        '    d = distance_sensor.distance(port.D)',
        '    if d != -1 and d < ${2:150}:',
        '        break',
        '    await runloop.sleep_ms(10)',
        'motor_pair.stop(PAR)'
      ].join('\n')
    },
    {
      label: 'girar 90° derecha',
      doc: 'Giro en el sitio de 90° a la derecha.',
      body: 'await motor_pair.move_tank_for_degrees(PAR, 180, 250, -250)'
    },
    {
      label: 'girar 90° izquierda',
      doc: 'Giro en el sitio de 90° a la izquierda.',
      body: 'await motor_pair.move_tank_for_degrees(PAR, 180, -250, 250)'
    },
    {
      label: 'cerrar garra',
      doc: 'Cierra la garra (motor C) para sujetar una pieza.',
      body: 'await motor.run_for_degrees(port.C, 90, 300)'
    },
    {
      label: 'abrir garra',
      doc: 'Abre la garra (motor C) para soltar la pieza.',
      body: 'await motor.run_for_degrees(port.C, -90, 300)'
    }
  ];

  const api = { SPIKE_API, HUB_SUBMODULES, TOP_MODULES, SNIPPETS };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.SpikeApi = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
