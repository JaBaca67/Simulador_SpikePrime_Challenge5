(function (root) {
  'use strict';

  const SCENARIOS = {
    oficial: {
      id: 'oficial',
      name: 'Challenge #4 · Estación Orbital (Oficial 5×5)',
      shortName: 'Oficial 5×5',
      description: 'Mapa oficial de la rúbrica: inicio (1,1), módulo en (1,3), entrega en (3,4) y 8 de energía.',
      rows: 5,
      cols: 5,
      start: [1, 1],
      energy: 8,
      modulePos: [1, 3],
      deliveryPos: [3, 4],
      obstacles: [
        [2, 3],
        [4, 2]
      ],
      locked: true
    },
    escombros: {
      id: 'escombros',
      name: 'Corredor de Escombros (6×6)',
      shortName: 'Escombros 6×6',
      description: 'Sector con asteroides y mamparos densos. Ideal para sensores ultrasónicos y evasión autónoma.',
      rows: 6,
      cols: 6,
      start: [1, 1],
      energy: 18,
      modulePos: [2, 5],
      deliveryPos: [6, 6],
      obstacles: [
        [1, 3],
        [2, 3],
        [3, 2],
        [3, 5],
        [4, 4],
        [5, 2],
        [5, 5]
      ],
      locked: false
    },
    modular: {
      id: 'modular',
      name: 'Estación Modular (7×7)',
      shortName: 'Modular 7×7',
      description: 'Plataforma extendida de 7×7 para navegación con giroscopio y motores SPIKE Prime.',
      rows: 7,
      cols: 7,
      start: [1, 1],
      energy: 18,
      modulePos: [5, 2],
      deliveryPos: [2, 6],
      obstacles: [
        [1, 4],
        [2, 2],
        [2, 4],
        [3, 4],
        [4, 2],
        [4, 5],
        [5, 4],
        [6, 3]
      ],
      locked: false
    },
    // Challenge #5 · Mesa de 1600 × 1000 mm (8 × 5 celdas de 200 mm).
    // Las posiciones son [fila, columna] y admiten decimales (centro de celda = entero).
    cohete: {
      id: 'cohete',
      name: 'Challenge #5 · Ensamblaje autónomo del cohete',
      shortName: 'Tierra',
      description: 'Lleva la sección a la plataforma verde y coloca la punta encima. Arrastra, agrega o elimina obstáculos antes de ejecutar.',
      challenge5: true,
      rows: 5,
      cols: 8,
      start: [3, 1],
      energy: 99,
      unlimitedEnergy: true,
      sonarSeesWalls: false,
      floorColor: 'white',
      obstacleHalf: 0.4,
      modulePos: [3, 3],
      deliveryPos: [3, 7],
      obstacles: [
        [3, 5]
      ],
      components: [
        { id: 'seccion', label: 'sección', row: 3, col: 3 },
        { id: 'punta', label: 'punta', row: 5, col: 7 }
      ],
      pad: { row: 3, col: 7 },
      marks: [
        { row: 3, col: 1, w: 1, h: 1, color: 'blue', label: 'SALIDA', for: 'start' },
        { row: 3, col: 3, w: 0.8, h: 0.8, color: 'yellow', label: 'SECCIÓN', for: 'seccion' },
        { row: 5, col: 7, w: 0.8, h: 0.8, color: 'red', label: 'PUNTA', for: 'punta' },
        { row: 3, col: 7, w: 1, h: 1, color: 'green', label: 'PLATAFORMA', for: 'pad' }
      ],
      locked: false,
      obstacleEditor: true,
      planet: 'tierra',
      mapTitle: 'Tierra · Plataforma de lanzamiento',
      theme: 'tierra',
      reto: {
        nivel: 1,
        historia: 'Mesa oficial del Challenge #5. Integra la sección y coloca la punta usando los tres sensores.',
        metas: [
          { tipo: 'ops', valor: 2, texto: 'Completar las 2 operaciones' },
          { tipo: 'contactos', valor: 0, texto: 'Sin contactos con obstáculos' },
          { tipo: 'tiempo', valor: 25, texto: 'En 25 s o menos (versión optimizada)' }
        ]
      }
    },

    // ---------------------------------------------------------------- retos espaciales
    // Mismas reglas del Challenge #5; cambia la distribución. Cada mapa tiene una solución
    // verificada en ejemplos/retos/ y en las pruebas automáticas.
    luna: {
      id: 'luna',
      name: 'Reto Luna · Mar de la Tranquilidad',
      shortName: 'Luna',
      mapTitle: 'Luna · Mar de la Tranquilidad',
      planet: 'luna',
      theme: 'luna',
      description: 'Base lunar: cruza entre dos rocas, integra la sección y trae la punta desde el norte.',
      challenge5: true,
      rows: 5,
      cols: 8,
      start: [3, 1],
      energy: 99,
      unlimitedEnergy: true,
      sonarSeesWalls: false,
      floorColor: 'white',
      obstacleHalf: 0.4,
      modulePos: [3, 4],
      deliveryPos: [3, 7],
      obstacles: [[2, 5], [4, 5], [5, 2]],
      components: [
        { id: 'seccion', label: 'sección', row: 3, col: 4 },
        { id: 'punta', label: 'punta', row: 1, col: 6 }
      ],
      pad: { row: 3, col: 7 },
      marks: [
        { row: 3, col: 1, w: 1, h: 1, color: 'blue', label: 'SALIDA', for: 'start' },
        { row: 3, col: 4, w: 0.8, h: 0.8, color: 'yellow', label: 'SECCIÓN', for: 'seccion' },
        { row: 1, col: 6, w: 0.8, h: 0.8, color: 'red', label: 'PUNTA', for: 'punta' },
        { row: 3, col: 7, w: 1, h: 1, color: 'green', label: 'PLATAFORMA', for: 'pad' }
      ],
      locked: false,
      obstacleEditor: true,
      reto: {
        nivel: 1,
        historia: 'La sonda dejó la sección del cohete en el mar de la Tranquilidad. Pasa entre las dos rocas sin tocarlas y trae la punta desde el cráter norte.',
        metas: [
          { tipo: 'ops', valor: 2, texto: 'Completar las 2 operaciones' },
          { tipo: 'contactos', valor: 0, texto: 'Sin tocar las rocas' },
          { tipo: 'tiempo', valor: 20, texto: 'En 20 s o menos' }
        ]
      }
    },
    marte: {
      id: 'marte',
      name: 'Reto Marte · Cráter Jezero',
      shortName: 'Marte',
      mapTitle: 'Marte · Cráter Jezero',
      planet: 'marte',
      theme: 'marte',
      description: 'Una roca bloquea el camino: usa el ultrasónico para decidir el desvío. La plataforma está al noreste.',
      challenge5: true,
      rows: 6,
      cols: 9,
      start: [5, 1],
      energy: 99,
      unlimitedEnergy: true,
      sonarSeesWalls: false,
      floorColor: 'white',
      obstacleHalf: 0.4,
      modulePos: [5, 3],
      deliveryPos: [2, 8],
      obstacles: [[5, 5], [4, 4], [2, 6], [4, 6], [6, 7]],
      components: [
        { id: 'seccion', label: 'sección', row: 5, col: 3 },
        { id: 'punta', label: 'punta', row: 5, col: 8 }
      ],
      pad: { row: 2, col: 8 },
      marks: [
        { row: 5, col: 1, w: 1, h: 1, color: 'blue', label: 'SALIDA', for: 'start' },
        { row: 5, col: 3, w: 0.8, h: 0.8, color: 'yellow', label: 'SECCIÓN', for: 'seccion' },
        { row: 5, col: 8, w: 0.8, h: 0.8, color: 'red', label: 'PUNTA', for: 'punta' },
        { row: 2, col: 8, w: 1, h: 1, color: 'green', label: 'PLATAFORMA', for: 'pad' }
      ],
      locked: false,
      obstacleEditor: true,
      reto: {
        nivel: 2,
        historia: 'En el cráter Jezero una roca tapa la ruta directa. El robot debe medir la distancia, desviarse por el norte y armar el cohete en la plataforma del noreste.',
        metas: [
          { tipo: 'ops', valor: 2, texto: 'Completar las 2 operaciones' },
          { tipo: 'contactos', valor: 0, texto: 'Sin tocar las rocas' },
          { tipo: 'desvio', valor: 60, texto: 'Desvío total de 60 mm o menos' }
        ]
      }
    },
    europa: {
      id: 'europa',
      name: 'Reto Europa · Llanura de hielo',
      shortName: 'Europa',
      mapTitle: 'Europa · Llanura de hielo',
      planet: 'europa',
      theme: 'europa',
      description: 'Bloques de hielo forman un paso estrecho. Precisión: poco desvío y ningún contacto.',
      challenge5: true,
      rows: 6,
      cols: 10,
      start: [2, 1],
      energy: 99,
      unlimitedEnergy: true,
      sonarSeesWalls: false,
      floorColor: 'white',
      obstacleHalf: 0.4,
      modulePos: [2, 4],
      deliveryPos: [5, 9],
      obstacles: [[1, 6], [3, 6], [4, 6], [5, 3], [6, 4], [3, 9.9]],
      components: [
        { id: 'seccion', label: 'sección', row: 2, col: 4 },
        { id: 'punta', label: 'punta', row: 6, col: 7 }
      ],
      pad: { row: 5, col: 9 },
      marks: [
        { row: 2, col: 1, w: 1, h: 1, color: 'blue', label: 'SALIDA', for: 'start' },
        { row: 2, col: 4, w: 0.8, h: 0.8, color: 'yellow', label: 'SECCIÓN', for: 'seccion' },
        { row: 6, col: 7, w: 0.8, h: 0.8, color: 'red', label: 'PUNTA', for: 'punta' },
        { row: 5, col: 9, w: 1, h: 1, color: 'green', label: 'PLATAFORMA', for: 'pad' }
      ],
      locked: false,
      obstacleEditor: true,
      reto: {
        nivel: 3,
        historia: 'Sobre el hielo de Europa, luna de Júpiter, los bloques dejan un único paso. Atraviésalo, integra la sección en la plataforma del sureste y coloca la punta con precisión.',
        metas: [
          { tipo: 'ops', valor: 2, texto: 'Completar las 2 operaciones' },
          { tipo: 'contactos', valor: 0, texto: 'Sin tocar el hielo' },
          { tipo: 'desvio', valor: 30, texto: 'Desvío total de 30 mm o menos' },
          { tipo: 'tiempo', valor: 30, texto: 'En 30 s o menos' }
        ]
      }
    },
    personalizado: {
      id: 'personalizado',
      name: 'Personalizado (Editable 5×5)',
      shortName: 'Personalizado 5×5',
      description: 'Tablero editable: haz clic en las celdas para colocar obstáculos o mover inicio, módulo y entrega.',
      rows: 5,
      cols: 5,
      start: [1, 1],
      energy: 10,
      modulePos: [1, 3],
      deliveryPos: [3, 4],
      obstacles: [
        [2, 3],
        [4, 2]
      ],
      locked: false,
      customizable: true
    }
  };

  const OFFICIAL_CASES = [
    {
      id: 'exito',
      label: '1. Entrega exitosa',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: [
        'mover("este")',
        'mover("este")',
        'recoger()',
        'mover("este")',
        'mover("sur")',
        'mover("sur")',
        'entregar()'
      ].join('\n'),
      expected: 'Misión completada en (3, 4), con 3 unidades de energía y el módulo entregado.'
    },
    {
      id: 'obstaculo',
      label: '2. Choque con obstáculo',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: [
        'mover("este")',
        'mover("este")',
        'recoger()',
        'mover("sur")'
      ].join('\n'),
      expected: 'Misión detenida en la línea 4. Hay un obstáculo en (2, 3). El robot permanece en (1, 3) con 6 unidades de energía y el módulo a bordo.'
    },
    {
      id: 'limite',
      label: '3. Salida del mapa',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: 'mover("norte")',
      expected: 'Misión detenida en la línea 1 por salida del mapa. El robot permanece en (1, 1) con 8 unidades de energía y el módulo sigue disponible.'
    },
    {
      id: 'carga',
      label: '4. Entrega sin carga',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: [
        'mover("este")',
        'mover("este")',
        'mover("este")',
        'mover("sur")',
        'mover("sur")',
        'entregar()'
      ].join('\n'),
      expected: 'Misión detenida en la línea 6. El robot está en (3, 4), con 3 unidades de energía y sin el módulo a bordo.'
    },
    {
      id: 'energia',
      label: '5. Energía agotada',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: [
        'mover("este")',
        'mover("oeste")',
        'mover("este")',
        'mover("oeste")',
        'mover("este")',
        'mover("oeste")',
        'mover("este")',
        'mover("oeste")',
        'mover("este")'
      ].join('\n'),
      expected: 'Misión detenida en la línea 9 por falta de energía. El robot permanece en (1, 1), con 0 unidades de energía y el módulo disponible.'
    },
    {
      id: 'codigo',
      label: '6. Instrucción desconocida',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: [
        'mover("este")',
        'volar()'
      ].join('\n'),
      expected: 'Código rechazado en la línea 2 por una instrucción desconocida. No se ejecuta ninguna acción. El robot conserva el estado inicial.'
    },
    {
      id: 'incompleta',
      label: '7. Misión incompleta (adicional)',
      mode: 'oficial',
      scenarioId: 'oficial',
      code: 'mover("este")',
      expected: 'Misión incompleta en (1, 2), con 7 unidades de energía y el módulo disponible.'
    }
  ];

  const LAB_EXAMPLES = [
    {
      id: 'lab_basica',
      label: 'SPIKE 0. Plantilla básica (Hub real)',
      mode: 'laboratorio',
      scenarioId: 'oficial',
      expectedStatus: 'incompleta',
      code: [
        '# Hub SPIKE Prime Real · Plantilla básica',
        'from spike import PrimeHub, MotorPair, Motor, DistanceSensor',
        '',
        'hub = PrimeHub()',
        'motores = MotorPair("A", "B")',
        'garra = Motor("C")',
        'sonar = DistanceSensor("D")',
        '',
        'print("Sonar frontal:", sonar.get_distance_cm(), "cm")',
        '',
        '# Avanza 20 cm (1 celda) usando los motores A y B:',
        'motores.move(20, "cm", speed=50)'
      ].join('\n'),
      expected: 'Plantilla inicial SPIKE Prime con PrimeHub, MotorPair, Motor y DistanceSensor.'
    },
    {
      id: 'spike_mision',
      label: 'SPIKE 1. Misión completa con Motores y Garra (5×5)',
      mode: 'laboratorio',
      scenarioId: 'oficial',
      code: [
        'from spike import PrimeHub, MotorPair, Motor, DistanceSensor',
        '',
        'hub = PrimeHub()',
        'motores = MotorPair("A", "B")',
        'garra = Motor("C")',
        'sonar = DistanceSensor("D")',
        '',
        'hub.motion_sensor.reset_yaw_angle()',
        'hub.light_matrix.write("GO")',
        '',
        '# Avanzar 40 cm (2 celdas) hasta el módulo en (1, 3)',
        'motores.move(40, "cm", speed=50)',
        'garra.run_for_degrees(90, speed=40)  # Cierra motor C y atrapa el módulo',
        '',
        '# Avanzar 20 cm, girar 90 grados a la derecha con move_tank y bajar 40 cm',
        'motores.move(20, "cm", speed=50)',
        'motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)',
        'print("Rumbo giroscopio:", hub.motion_sensor.get_yaw_angle(), "deg")',
        '',
        'motores.move(40, "cm", speed=50)',
        'garra.run_for_degrees(-90, speed=40) # Abre garra sobre zona de ensamblaje'
      ].join('\n'),
      expected: 'Completa la misión usando física diferencial real (cm, grados de rueda y motor C).'
    },
    {
      id: 'spike_sonar',
      label: 'SPIKE 2. Navegación reactiva con Sonar (Escombros 6×6)',
      mode: 'laboratorio',
      scenarioId: 'escombros',
      code: [
        'from spike import PrimeHub, MotorPair, Motor, DistanceSensor',
        '',
        'hub = PrimeHub()',
        'motores = MotorPair("A", "B")',
        'garra = Motor("C")',
        'sonar = DistanceSensor("D")',
        '',
        'def girar_90(sentido="derecha"):',
        '    if sentido == "derecha":',
        '        motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)',
        '    else:',
        '        motores.move_tank(180, "degrees", left_speed=-40, right_speed=40)',
        '',
        '# Avanzar hasta detectar el muro/obstáculo de frente (< 22 cm)',
        'while sonar.get_distance_cm() > 22:',
        '    motores.move(20, "cm", speed=50)',
        'print("Obstáculo detectado a", sonar.get_distance_cm(), "cm")',
        '',
        '# Retroceder, bajar por corredor sur y rodear hacia (2, 5)',
        'motores.move(-20, "cm", speed=50)',
        'girar_90("derecha")',
        'motores.move(60, "cm", speed=50)',
        'girar_90("izquierda")',
        'motores.move(40, "cm", speed=50)',
        'girar_90("izquierda")',
        'motores.move(20, "cm", speed=50)',
        'girar_90("derecha")',
        'motores.move(20, "cm", speed=50)',
        'girar_90("izquierda")',
        'motores.move(20, "cm", speed=50)',
        'girar_90("derecha")',
        'motores.move(20, "cm", speed=50)',
        '',
        'garra.run_for_degrees(90, speed=40)',
        'motores.move(20, "cm", speed=50)',
        'girar_90("derecha")',
        'motores.move(80, "cm", speed=50)',
        'garra.run_for_degrees(-90, speed=40)'
      ].join('\n'),
      expected: 'Usa DistanceSensor en tiempo real con un bucle while para detectar el obstáculo.'
    },
    {
      id: 'spike_app3',
      label: 'SPIKE 3. API Oficial SPIKE App 3 async (5×5)',
      mode: 'laboratorio',
      scenarioId: 'oficial',
      code: [
        'from hub import port, light_matrix, motion_sensor',
        'import motor, motor_pair, distance_sensor, runloop',
        '',
        'async def main():',
        '    motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)',
        '    light_matrix.write("C4")',
        '    print("Sonar inicial (mm):", distance_sensor.distance(port.D))',
        '',
        '    # 40 cm = 818 grados de rueda (circunferencia 17.6 cm)',
        '    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 818, 0, velocity=360)',
        '    await motor.run_for_degrees(port.C, 90, 300)',
        '',
        '    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 409, 0, velocity=360)',
        '    await motor_pair.move_tank_for_degrees(motor_pair.PAIR_1, 180, 300, -300)',
        '    await motor_pair.move_for_degrees(motor_pair.PAIR_1, 818, 0, velocity=360)',
        '    await motor.run_for_degrees(port.C, -90, 300)',
        '',
        'runloop.run(main())'
      ].join('\n'),
      expected: 'Ejecuta código asíncrono oficial de LEGO SPIKE App 3 (runloop + hub.port).'
    },
    {
      id: 'spike_gyro',
      label: 'SPIKE 4. Giroscopio y color en Modular (7×7)',
      mode: 'laboratorio',
      scenarioId: 'modular',
      code: [
        'from spike import PrimeHub, MotorPair, Motor, ColorSensor',
        '',
        'hub = PrimeHub()',
        'motores = MotorPair("A", "B")',
        'garra = Motor("C")',
        'color = ColorSensor("E")',
        '',
        'hub.motion_sensor.reset_yaw_angle()',
        'motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)',
        'motores.move(80, "cm", speed=60)',
        'motores.move_tank(180, "degrees", left_speed=-40, right_speed=40)',
        'motores.move(20, "cm", speed=60)',
        '',
        'print("Color bajo rover:", color.get_color())',
        'garra.run_for_degrees(90, speed=45)',
        '',
        'motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)',
        'motores.move(40, "cm", speed=60)',
        'motores.move_tank(180, "degrees", left_speed=-40, right_speed=40)',
        'motores.move(80, "cm", speed=60)',
        'motores.move_tank(180, "degrees", left_speed=-40, right_speed=40)',
        'motores.move(100, "cm", speed=60)',
        'print("Color zona final:", color.get_color(), "| Yaw:", hub.motion_sensor.get_yaw_angle())',
        'garra.run_for_degrees(-90, speed=45)'
      ].join('\n'),
      expected: 'Usa ColorSensor + Giroscopio real en el escenario Modular 7×7.'
    }
  ];

  // Challenge #5 · programas en SPIKE App 3. Las misiones se cargan desde ejemplos/*.py
  // para que el archivo entregado y el del simulador sean el mismo.
  const C5_HEAD = [
    'from hub import port, light_matrix',
    'import motor, motor_pair, runloop',
    'import color, color_sensor, distance_sensor, force_sensor',
    '',
    'PAR = motor_pair.PAIR_1',
    ''
  ];
  const C5_EXAMPLES = [
    {
      id: 'mision_inicial',
      label: 'Misión inicial',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      file: 'ejemplos/mision_inicial.py',
      expected: 'Completa 2/2 operaciones (sección integrada y punta colocada) usando fuerza, ultrasónico y color.'
    },
    {
      id: 'mision_optimizada',
      label: 'Misión optimizada',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      file: 'ejemplos/mision_optimizada.py',
      expected: 'Completa 2/2 operaciones en menos tiempo y con menor desvío que la versión inicial.'
    },
    {
      id: 'c5_color',
      label: 'Prueba 1 · Marca de color',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      code: [
        ...C5_HEAD,
        'NOMBRES = {color.BLUE: "azul", color.YELLOW: "amarillo", color.WHITE: "blanco",',
        '           color.GREEN: "verde", color.RED: "rojo", color.BLACK: "negro"}',
        '',
        'async def main():',
        '    motor_pair.pair(PAR, port.A, port.B)',
        '    print("Bajo el robot:", NOMBRES.get(color_sensor.color(port.E)))',
        '    # Avanza hasta reconocer la marca amarilla de la sección',
        '    motor_pair.move(PAR, 0, velocity=200)',
        '    while color_sensor.color(port.E) != color.YELLOW:',
        '        await runloop.sleep_ms(10)',
        '    motor_pair.stop(PAR)',
        '    print("Marca reconocida:", NOMBRES.get(color_sensor.color(port.E)))',
        '    light_matrix.write("Y")',
        '',
        'runloop.run(main())'
      ].join('\n'),
      expected: 'El robot se detiene sobre la marca amarilla; la consola muestra "azul" y luego "amarillo".'
    },
    {
      id: 'c5_fuerza',
      label: 'Prueba 2 · Contacto',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      code: [
        ...C5_HEAD,
        'async def main():',
        '    motor_pair.pair(PAR, port.A, port.B)',
        '    print("Fuerza inicial:", force_sensor.force(port.F), "dN")',
        '    motor_pair.move(PAR, 0, velocity=250)',
        '    while not force_sensor.pressed(port.F):',
        '        await runloop.sleep_ms(10)',
        '    motor_pair.stop(PAR)',
        '    print("¡Contacto! Fuerza:", force_sensor.force(port.F), "dN")',
        '    # Reacción al contacto: retrocede 10 cm',
        '    await motor_pair.move_for_degrees(PAR, -204, 0, velocity=250)',
        '    print("Tras retroceder:", force_sensor.pressed(port.F))',
        '',
        'runloop.run(main())'
      ].join('\n'),
      expected: 'El sensor de fuerza se presiona al tocar la sección, el robot se detiene y retrocede.'
    },
    {
      id: 'c5_distancia',
      label: 'Prueba 3 · Obstáculo ultrasónico',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      code: [
        ...C5_HEAD,
        '# Mueve el obstáculo con el mouse y vuelve a ejecutar: la lectura cambia.',
        '# Si no hay nada al frente (o está a más de 2000 mm) devuelve -1.',
        'async def main():',
        '    motor_pair.pair(PAR, port.A, port.B)',
        '    await motor_pair.move_tank_for_degrees(PAR, 180, -250, 250)  # mira al norte',
        '    await motor_pair.move_for_degrees(PAR, 409, 0, velocity=300)  # fila 2',
        '    await motor_pair.move_tank_for_degrees(PAR, 180, 250, -250)  # mira al este',
        '    d = distance_sensor.distance(port.D)',
        '    print("Distancia inicial:", d, "mm")',
        '    motor_pair.move(PAR, 0, velocity=300)',
        '    while True:',
        '        d = distance_sensor.distance(port.D)',
        '        if d != -1 and d < 150:',
        '            print("Obstáculo a", d, "mm: me detengo antes de tocarlo")',
        '            break',
        '        if force_sensor.pressed(port.F):',
        '            print("Contacto sin aviso del ultrasónico")',
        '            break',
        '        await runloop.sleep_ms(10)',
        '    motor_pair.stop(PAR)',
        '',
        'runloop.run(main())'
      ].join('\n'),
      expected: 'Sin obstáculo en la fila 2 recorre la mesa; agrega uno en la fila 2 y se detiene a menos de 150 mm.'
    },
    {
      id: 'c5_no_admitida',
      label: 'Prueba 4 · Instrucción no admitida',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      code: [
        ...C5_HEAD,
        'async def main():',
        '    motor_pair.pair(PAR, port.A, port.B)',
        '    await motor_pair.move_for_degrees(PAR, 200, 0)',
        '    motor_pair.volar(PAR)   # no existe en SPIKE Prime',
        '',
        'runloop.run(main())'
      ].join('\n'),
      expected: 'Error en la línea 10: motor_pair.volar no está admitida por el simulador.'
    },
    {
      id: 'c5_ciclo',
      label: 'Prueba 5 · Ciclo infinito',
      mode: 'laboratorio',
      scenarioId: 'cohete',
      code: [
        ...C5_HEAD,
        'vueltas = 0',
        'while True:          # sin condición de salida',
        '    vueltas += 1',
        ''
      ].join('\n'),
      expected: 'El intérprete corta el ciclo por el límite de ejecución e indica la línea.'
    }
  ];

  const api = {
    SCENARIOS,
    OFFICIAL_CASES,
    LAB_EXAMPLES,
    C5_EXAMPLES
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.Scenarios = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
