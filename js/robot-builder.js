// Visor de armado 3D del robot del Challenge #5 (modelo propio con piezas estilo LEGO Technic).
// Las medidas coinciden con el simulador: rueda Ø56 mm, trocha 112 mm, sensores de
// color a 60 mm, ultrasónico a 72 mm, fuerza a 84 mm y centro de la garra a 110 mm.
// Unidades: milímetros. Ejes: +x adelante, +y arriba, +z derecha del robot.
// Paso del sistema Technic: 8 mm entre agujeros.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const OFFICIAL_URL = 'https://education.lego.com/en-us/product-resources/spike-prime/downloads/building-instructions';

// Colores de las piezas del set SPIKE Prime
const COLORS = {
  hubYellow: 0xf8c800,
  hubWhite: 0xf4f4f0,
  white: 0xf2f2ee,
  lightGray: 0xa0a5a9,   // light bluish gray
  darkGray: 0x6c6e68,    // dark bluish gray
  azure: 0x078bc9,       // dark azure
  mazure: 0x36aebf,      // medium azure
  magenta: 0xc8237a,
  black: 0x1b1d20,
  tire: 0x161718,
  pinBlue: 0x0a5cd6,
  eye: 0x101418,
  red: 0xd01012,
  cable: 0x202225,
  matrixOn: 0xffffff,
  matrixOff: 0x3a3a38
};

// Pasos de armado: piezas que agrega cada paso y explicación para el estudiante
export const BUILD_STEPS = [
  {
    title: 'Chasis y rueda loca',
    parts: ['chasis', 'rueda_loca'],
    text: 'Dos vigas Technic de 15 agujeros unidas por travesaños forman la base. Los pines negros (con fricción) fijan las vigas. La rueda loca trasera mantiene el robot estable sin frenar los giros.',
    port: null
  },
  {
    title: 'Motores grandes A y B',
    parts: ['motor_A', 'motor_B'],
    text: 'Dos motores grandes, uno a cada lado, forman la tracción diferencial: si giran igual el robot avanza; si giran opuestos, gira en el sitio.',
    port: 'A · B',
    code: 'motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)'
  },
  {
    title: 'Ruedas de 56 mm',
    parts: ['rueda_A', 'rueda_B'],
    text: 'Una vuelta de rueda (360°) avanza 176 mm. Por eso 409° ≈ 200 mm, una celda de la mesa. Separación entre ruedas: 112 mm.',
    port: null,
    code: 'await motor_pair.move_for_degrees(PAR, 409, 0, velocity=300)'
  },
  {
    title: 'Hub SPIKE Prime',
    parts: ['hub', 'cable_A', 'cable_B'],
    text: 'El hub es el cerebro: ejecuta el programa Python, tiene matriz de luces 5×5, giroscopio y 6 puertos (A, C, E a la izquierda; B, D, F a la derecha). Conecta los motores a A y B.',
    port: 'A · B',
    code: 'from hub import port, light_matrix'
  },
  {
    title: 'Motor mediano C y garra',
    parts: ['motor_C', 'garra', 'cable_C'],
    text: 'El motor mediano abre y cierra la garra de vigas. Ángulos positivos cierran; negativos abren. El centro de la garra queda 110 mm delante del centro del robot.',
    port: 'C',
    code: 'await motor.run_for_degrees(port.C, 90, 300)   # cerrar'
  },
  {
    title: 'Sensor ultrasónico D',
    parts: ['sensor_D', 'cable_D'],
    text: 'Mide la distancia al frente en milímetros (40 a 2000 mm). Sin lectura válida devuelve -1. Está 72 mm delante del centro.',
    port: 'D',
    code: 'd = distance_sensor.distance(port.D)'
  },
  {
    title: 'Sensor de color E',
    parts: ['sensor_E', 'cable_E'],
    text: 'Mira hacia el piso 60 mm delante del centro y reconoce las marcas de la mesa: azul (salida), amarillo, rojo y verde (plataforma).',
    port: 'E',
    code: 'color_sensor.color(port.E) == color.GREEN'
  },
  {
    title: 'Sensor de fuerza F',
    parts: ['sensor_F', 'cable_F'],
    text: 'El botón frontal (84 mm delante del centro) se presiona al tocar una pieza o un obstáculo. Mide de 0 a 100 decinewtons.',
    port: 'F',
    code: 'force_sensor.pressed(port.F)'
  },
  {
    title: 'Robot completo · explóralo',
    parts: [],
    text: 'Haz clic en los puntos numerados (o directamente sobre una pieza) para ver qué hace, a qué puerto va, su lectura en vivo y probarla.',
    port: 'A–F'
  }
];

// Puntos interactivos del robot terminado
export const HOTSPOTS = [
  {
    id: 'hub', n: 1, part: 'hub', pos: [-6, 100, 0], title: 'Hub SPIKE Prime', port: '—',
    text: 'Ejecuta tu programa Python. La matriz 5×5 muestra texto e íconos; el giroscopio mide el rumbo.',
    api: ['light_matrix.write("OK")', 'motion_sensor.tilt_angles()'], action: 'matrix', actionLabel: 'Mostrar en la matriz'
  },
  {
    id: 'A', n: 2, part: 'motor_A', pos: [-4, 62, -40], title: 'Motor grande A · izquierdo', port: 'A',
    text: 'Mueve la rueda izquierda. Junto con B forma el par de motores (motor_pair).',
    api: ['motor_pair.pair(motor_pair.PAIR_1, port.A, port.B)', 'await motor_pair.move_for_degrees(PAR, 409, 0)'], action: 'drive', actionLabel: 'Avanzar'
  },
  {
    id: 'B', n: 3, part: 'motor_B', pos: [-4, 62, 40], title: 'Motor grande B · derecho', port: 'B',
    text: 'Mueve la rueda derecha. Si A y B giran en sentidos opuestos, el robot gira en el sitio.',
    api: ['await motor_pair.move_tank_for_degrees(PAR, 180, 350, -350)'], action: 'turn', actionLabel: 'Girar en el sitio'
  },
  {
    id: 'C', n: 4, part: 'garra', pos: [112, 44, 0], title: 'Motor mediano C · garra', port: 'C',
    text: 'Abre y cierra la garra. El centro de la pieza sujeta queda 110 mm delante del centro del robot.',
    api: ['await motor.run_for_degrees(port.C, 90, 300)   # cerrar', 'await motor.run_for_degrees(port.C, -90, 300)  # abrir'], action: 'claw', actionLabel: 'Cerrar y abrir'
  },
  {
    id: 'D', n: 5, part: 'sensor_D', pos: [84, 94, 0], title: 'Sensor ultrasónico D', port: 'D', live: 'dist',
    text: 'Mide la distancia al frente en mm (40–2000). Sin eco válido devuelve -1. Está 72 mm delante del centro.',
    api: ['distance_sensor.distance(port.D)'], action: 'sonar', actionLabel: 'Emitir pulso'
  },
  {
    id: 'E', n: 6, part: 'sensor_E', pos: [62, 6, -30], title: 'Sensor de color E', port: 'E', live: 'color',
    text: 'Mira al piso 60 mm delante del centro. Reconoce las marcas: azul, amarillo, rojo, verde; el tapete se lee blanco.',
    api: ['color_sensor.color(port.E)', 'color_sensor.color(port.E) == color.GREEN'], action: 'color', actionLabel: 'Leer colores'
  },
  {
    id: 'F', n: 7, part: 'sensor_F', pos: [96, 30, 22], title: 'Sensor de fuerza F', port: 'F', live: 'force',
    text: 'El botón frontal está 84 mm delante del centro. Se presiona al tocar una pieza u obstáculo (0–100 dN).',
    api: ['force_sensor.pressed(port.F)', 'force_sensor.force(port.F)'], action: 'press', actionLabel: 'Presionar'
  },
  {
    id: 'ruedas', n: 8, part: 'rueda_B', pos: [0, 30, 76], title: 'Ruedas de 56 mm', port: '—',
    text: '360° de rueda = 176 mm. 409° ≈ 200 mm (una celda). La trocha (distancia entre ruedas) es 112 mm.',
    api: ['GRADOS_CELDA = 409'], action: 'drive', actionLabel: 'Girar ruedas'
  }
];

// ---------------------------------------------------------------- fábrica de piezas
function plastic(color, opts = {}) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.32, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.25, ...opts
  });
}
const HOLE_MAT = new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.85 });

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function rbox(w, h, d, color, x, y, z, radius = 2, opts) {
  return mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)), plastic(color, opts), x, y, z);
}

function cylinder(r, h, color, opts, segs = 32) {
  return mesh(new THREE.CylinderGeometry(r, r, h, segs), plastic(color, opts));
}

// Agujero Technic: anillo oscuro (cilindro) + borde (toro), con el eje indicado
function technicHole(axis, length) {
  const g = new THREE.Group();
  const h = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, length + 0.2, 20), HOLE_MAT);
  g.add(h);
  if (axis === 'x') g.rotation.z = Math.PI / 2;
  if (axis === 'z') g.rotation.x = Math.PI / 2;
  g.userData.noHighlight = true;
  return g;
}

// Viga Technic gruesa (liftarm): extremos redondeados y agujeros cada 8 mm.
// Se construye a lo largo de x; along='z' la gira 90°. Los agujeros atraviesan el ancho (horizontal).
function liftarm(holes, color, along = 'x') {
  const len = (holes - 1) * 8;
  const g = new THREE.Group();
  const mat = plastic(color);
  const body = mesh(new THREE.BoxGeometry(len, 7.2, 7.4), mat);
  g.add(body);
  [-len / 2, len / 2].forEach((x) => {
    const end = mesh(new THREE.CylinderGeometry(3.6, 3.6, 7.4, 28), mat, x, 0, 0);
    end.rotation.x = Math.PI / 2;
    g.add(end);
  });
  for (let i = 0; i < holes; i += 1) {
    const hole = technicHole('z', 7.4);
    hole.position.x = -len / 2 + i * 8;
    g.add(hole);
  }
  if (along === 'z') g.rotation.y = Math.PI / 2;
  return g;
}

// Pin Technic (negro con fricción o azul) que asoma por un agujero
function pin(color, x, y, z, axis = 'z') {
  const g = new THREE.Group();
  const head = cylinder(3, 1.6, color, {}, 18);
  const shaft = cylinder(2.3, 4, color, {}, 18);
  shaft.position.y = -2.4;
  g.add(head, shaft);
  if (axis === 'z') g.rotation.x = Math.PI / 2;
  if (axis === '-z') g.rotation.x = -Math.PI / 2;
  if (axis === 'x') g.rotation.z = -Math.PI / 2;
  g.position.set(x, y, z);
  return g;
}

// Fila de agujeros sobre una cara de una pieza (motores, hub, sensores)
function holeRow(count, step, start, fixed, axis, depth = 1.2) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i += 1) {
    const h = technicHole(axis, depth);
    const p = start.clone().addScaledVector(step, i);
    h.position.copy(p);
    g.add(h);
  }
  return g;
}

// Cruz de eje (agujero "+" de los rotores)
function axleCross(color = 0x0c0d0f, size = 4.8, depth = 0.8) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(size, 1.8, depth), m));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, size, depth), m));
  g.userData.noHighlight = true;
  return g;
}

function textSprite(text, bg = '#111827', fg = '#ffffff', size = 64) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.beginPath();
  g.arc(64, 64, 58, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = fg;
  g.font = `bold ${size}px Segoe UI, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(9, 9, 1);
  s.renderOrder = 10;
  return s;
}

// Puntos de conexión de los puertos del hub (lado izquierdo z<0: A C E; derecho z>0: B D F)
const HUB = { x: -6, y: 76, len: 88, wid: 56, hgt: 32 };
const PORT_POS = {
  A: new THREE.Vector3(HUB.x - 28, HUB.y - 8, -HUB.wid / 2 - 1),
  C: new THREE.Vector3(HUB.x, HUB.y - 8, -HUB.wid / 2 - 1),
  E: new THREE.Vector3(HUB.x + 28, HUB.y - 8, -HUB.wid / 2 - 1),
  B: new THREE.Vector3(HUB.x - 28, HUB.y - 8, HUB.wid / 2 + 1),
  D: new THREE.Vector3(HUB.x, HUB.y - 8, HUB.wid / 2 + 1),
  F: new THREE.Vector3(HUB.x + 28, HUB.y - 8, HUB.wid / 2 + 1)
};

function cable(port, to, mid) {
  const from = PORT_POS[port];
  const side = from.z < 0 ? -1 : 1;
  const pts = [
    from.clone().add(new THREE.Vector3(0, 0, side * 3)),
    new THREE.Vector3(from.x, from.y - 4, from.z + side * 12),
    mid || new THREE.Vector3((from.x + to.x) / 2, (from.y + to.y) / 2 + 8, from.z + side * 16),
    to
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.Group();
  g.add(mesh(new THREE.TubeGeometry(curve, 56, 1.9, 10, false), plastic(COLORS.cable, { roughness: 0.6, clearcoat: 0.1 })));
  g.add(rbox(10, 7, 6, COLORS.black, from.x, from.y, from.z + side * 2, 1.2));
  return g;
}

// Motor grande SPIKE: cuerpo blanco redondeado, cara de agujeros y rotor gris con cruz
function largeMotor(side) {
  const g = new THREE.Group();
  const s = side;
  g.add(rbox(64, 40, 22, COLORS.white, -4, 36, s * 36, 6));
  // agujeros en la cara superior y en la cara exterior
  g.add(holeRow(7, new THREE.Vector3(8, 0, 0), new THREE.Vector3(-28, 56.2, s * 36), 0, 'y'));
  g.add(holeRow(3, new THREE.Vector3(8, 0, 0), new THREE.Vector3(-28, 44, s * 47.2), 0, 'z'));
  // rotor de salida
  const rotor = cylinder(11, 3, COLORS.lightGray);
  rotor.rotation.x = Math.PI / 2;
  rotor.position.set(0, 28, s * 47.8);
  g.add(rotor);
  const cross = axleCross();
  cross.position.set(0, 28, s * 49.4);
  g.add(cross);
  for (let k = 0; k < 4; k += 1) {
    const h = technicHole('z', 1);
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    h.position.set(Math.cos(a) * 7, 28 + Math.sin(a) * 7, s * 49.4);
    g.add(h);
  }
  // pines que lo sujetan al chasis
  g.add(pin(COLORS.black, -20, 14, s * 25, s < 0 ? 'z' : '-z'));
  g.add(pin(COLORS.black, 12, 14, s * 25, s < 0 ? 'z' : '-z'));
  return g;
}

// Rueda 56 × 14: llanta gris con 6 rayos y neumático negro con dibujo
function wheel(side) {
  const outer = new THREE.Group();
  outer.position.set(0, 28, side * 58);
  const spin = new THREE.Group();
  outer.add(spin);
  const tire = mesh(new THREE.TorusGeometry(21.5, 6.8, 20, 48), plastic(COLORS.tire, { roughness: 0.85, clearcoat: 0 }));
  spin.add(tire);
  for (let k = 0; k < 24; k += 1) {
    const tread = mesh(new THREE.BoxGeometry(2.6, 2, 13), plastic(COLORS.tire, { roughness: 0.9, clearcoat: 0 }));
    const a = (k / 24) * Math.PI * 2;
    tread.position.set(Math.cos(a) * 28, Math.sin(a) * 28, 0);
    tread.rotation.z = a;
    spin.add(tread);
  }
  const rimMat = plastic(COLORS.lightGray);
  const rimRing = mesh(new THREE.CylinderGeometry(17.5, 17.5, 12, 40, 1, true), rimMat);
  rimRing.rotation.x = Math.PI / 2;
  spin.add(rimRing);
  const hubDisc = mesh(new THREE.CylinderGeometry(7, 7, 12, 24), rimMat);
  hubDisc.rotation.x = Math.PI / 2;
  spin.add(hubDisc);
  for (let k = 0; k < 6; k += 1) {
    const spoke = mesh(new THREE.BoxGeometry(11, 4, 3), rimMat);
    const a = (k / 6) * Math.PI * 2;
    spoke.position.set(Math.cos(a) * 12, Math.sin(a) * 12, side * 3);
    spoke.rotation.z = a;
    spin.add(spoke);
  }
  const cross = axleCross(0x0c0d0f, 5, 12.4);
  spin.add(cross);
  outer.userData.spin = spin;
  return outer;
}

function buildParts() {
  const P = {};

  // Chasis: vigas laterales de 15 agujeros, travesaños y pines
  const chasis = new THREE.Group();
  [-22, 22].forEach((z) => {
    const b = liftarm(15, COLORS.azure);
    b.position.set(-6, 18, z);
    chasis.add(b);
  });
  [-58, 46].forEach((x) => {
    const c = liftarm(7, COLORS.lightGray, 'z');
    c.position.set(x, 26, 0);
    chasis.add(c);
  });
  const plateMat = plastic(COLORS.darkGray);
  chasis.add(mesh(new RoundedBoxGeometry(96, 3, 36, 2, 1.2), plateMat, -6, 12.5, 0));
  [-58, 46].forEach((x) => [-22, 22].forEach((z) => chasis.add(pin(COLORS.pinBlue, x, 26, z + (z < 0 ? -4.4 : 4.4), z < 0 ? 'z' : '-z'))));
  P.chasis = chasis;

  const caster = new THREE.Group();
  caster.add(rbox(20, 12, 22, COLORS.black, -70, 13, 0, 3));
  const ball = mesh(new THREE.SphereGeometry(7, 28, 18), new THREE.MeshPhysicalMaterial({ color: 0xd8dde3, metalness: 0.9, roughness: 0.15 }), -70, 7, 0);
  caster.add(ball);
  P.rueda_loca = caster;

  // Motores grandes y ruedas
  ['A', 'B'].forEach((name) => {
    const s = name === 'A' ? -1 : 1;
    P[`motor_${name}`] = largeMotor(s);
    P[`rueda_${name}`] = wheel(s);
  });

  // Hub: carcasa amarilla con agujeros laterales, cara blanca, matriz 5×5, botón con anillo de luz
  const hub = new THREE.Group();
  hub.add(rbox(HUB.len, HUB.hgt, HUB.wid, COLORS.hubYellow, HUB.x, HUB.y, 0, 5));
  hub.add(rbox(HUB.len - 8, 2.4, HUB.wid - 8, COLORS.hubWhite, HUB.x, HUB.y + HUB.hgt / 2 + 0.4, 0, 1.2));
  [-1, 1].forEach((s) => {
    hub.add(holeRow(10, new THREE.Vector3(8, 0, 0), new THREE.Vector3(HUB.x - 36, HUB.y + 6, s * (HUB.wid / 2 + 0.1)), 0, 'z'));
  });
  hub.add(holeRow(6, new THREE.Vector3(0, 0, 8), new THREE.Vector3(HUB.x - HUB.len / 2 - 0.1, HUB.y + 6, -20), 0, 'x'));
  const lit = new Set([1, 3, 5, 9, 10, 14, 16, 17, 18]); // carita sonriente
  const matrix = [];
  for (let i = 0; i < 5; i += 1) {
    for (let j = 0; j < 5; j += 1) {
      const on = lit.has(i * 5 + j);
      const px = rbox(5.2, 1.4, 5.2, on ? COLORS.matrixOn : COLORS.matrixOff, HUB.x + 14 - i * 7.2, HUB.y + HUB.hgt / 2 + 2, (j - 2) * 7.2, 0.8,
        on ? { emissive: 0xffffff, emissiveIntensity: 0.9 } : { roughness: 0.6 });
      px.userData.noHighlight = true;
      px.userData.pixel = [i, j];
      matrix.push(px);
      hub.add(px);
    }
  }
  hub.userData.matrix = matrix;
  const btn = cylinder(5.4, 2, 0xe9e9e9);
  btn.position.set(HUB.x - 30, HUB.y + HUB.hgt / 2 + 2, 0);
  hub.add(btn);
  const ring = mesh(new THREE.TorusGeometry(6.6, 0.9, 10, 32), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(HUB.x - 30, HUB.y + HUB.hgt / 2 + 1.8, 0);
  ring.userData.noHighlight = true;
  hub.add(ring);
  Object.entries(PORT_POS).forEach(([name, p]) => {
    const sock = rbox(12, 8, 2.4, 0x2a2c30, p.x, p.y, p.z, 1);
    sock.userData.noHighlight = true;
    hub.add(sock);
    const t = textSprite(name, '#1f2328', '#ffd500', 80);
    t.position.set(p.x, p.y + 9, p.z + (p.z < 0 ? -3 : 3));
    t.scale.set(7, 7, 1);
    hub.add(t);
  });
  P.hub = hub;

  P.cable_A = cable('A', new THREE.Vector3(-22, 52, -48));
  P.cable_B = cable('B', new THREE.Vector3(-22, 52, 48));

  // Motor mediano C y garra de vigas
  const motorC = new THREE.Group();
  motorC.add(rbox(34, 26, 30, COLORS.white, 52, 40, 0, 5));
  motorC.add(holeRow(3, new THREE.Vector3(8, 0, 0), new THREE.Vector3(44, 53.2, -8), 0, 'y'));
  motorC.add(holeRow(3, new THREE.Vector3(8, 0, 0), new THREE.Vector3(44, 53.2, 8), 0, 'y'));
  const rotorC = cylinder(8, 3, COLORS.lightGray);
  rotorC.rotation.z = Math.PI / 2;
  rotorC.position.set(70, 40, 0);
  motorC.add(rotorC);
  const crossC = axleCross();
  crossC.rotation.y = Math.PI / 2;
  crossC.position.set(71.6, 40, 0);
  motorC.add(crossC);
  P.motor_C = motorC;

  const garra = new THREE.Group();
  const cross = liftarm(7, COLORS.black, 'z');
  cross.position.set(74, 28, 0);
  garra.add(cross);
  const jaws = [];
  [-1, 1].forEach((s) => {
    const jaw = new THREE.Group();
    jaw.position.set(74, 22, s * 20);
    const arm = liftarm(7, COLORS.magenta);
    arm.position.set(24, 0, 0);
    jaw.add(arm);
    const tip = liftarm(3, COLORS.magenta, 'z');
    tip.position.set(48, 0, -s * 8);
    jaw.add(tip);
    jaw.add(pin(COLORS.black, 0, 6, 0, 'x'));
    jaw.userData.side = s;
    jaws.push(jaw);
    garra.add(jaw);
  });
  garra.userData.jaws = jaws;
  P.garra = garra;
  P.cable_C = cable('C', new THREE.Vector3(40, 46, -16));

  // Sensor ultrasónico D: cuerpo blanco, frente negro y dos "ojos" con anillo de luces
  const sD = new THREE.Group();
  sD.add(rbox(16, 24, 56, COLORS.white, 70, 66, 0, 4));
  sD.add(rbox(3, 22, 52, COLORS.black, 78.6, 66, 0, 1.2));
  const eyes = [];
  [-1, 1].forEach((s) => {
    const eye = cylinder(9.5, 4, COLORS.eye, { roughness: 0.2 });
    eye.rotation.z = Math.PI / 2;
    eye.position.set(80.5, 66, s * 13);
    sD.add(eye);
    for (let k = 0; k < 4; k += 1) {
      const seg = mesh(new THREE.TorusGeometry(10.6, 0.9, 8, 10, Math.PI / 2.6), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xbfe9ff, emissiveIntensity: 0.25 }));
      seg.rotation.y = Math.PI / 2;
      seg.rotation.x = (k / 4) * Math.PI * 2 + 0.25;
      seg.position.set(80.8, 66, s * 13);
      seg.userData.noHighlight = true;
      eyes.push(seg);
      sD.add(seg);
    }
  });
  sD.add(holeRow(3, new THREE.Vector3(0, 0, 8), new THREE.Vector3(70, 78.1, -8), 0, 'y'));
  const cone = new THREE.Mesh(new THREE.ConeGeometry(70, 420, 40, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
  cone.rotation.z = Math.PI / 2;
  cone.position.set(82 + 210, 66, 0);
  cone.userData.noHighlight = true;
  sD.add(cone);
  sD.userData.cone = cone;
  sD.userData.eyes = eyes;
  P.sensor_D = sD;
  P.cable_D = cable('D', new THREE.Vector3(64, 72, 24));

  // Sensor de color E (mira al piso): cuerpo blanco, cara negra con lente y luz
  const sE = new THREE.Group();
  sE.add(rbox(22, 20, 22, COLORS.white, 60, 16, 0, 4));
  sE.add(rbox(18, 2, 18, COLORS.black, 60, 5.6, 0, 0.8));
  sE.add(holeRow(2, new THREE.Vector3(8, 0, 0), new THREE.Vector3(56, 16, -11.2), 0, 'z'));
  const lens = cylinder(4.6, 1.2, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.9 });
  lens.position.set(60, 4.4, 0);
  lens.userData.noHighlight = true;
  sE.add(lens);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(12, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(60, 0.6, 0);
  spot.userData.noHighlight = true;
  sE.add(spot);
  sE.userData.lens = lens;
  sE.userData.spot = spot;
  P.sensor_E = sE;
  P.cable_E = cable('E', new THREE.Vector3(50, 24, -13), new THREE.Vector3(30, 42, -38));

  // Sensor de fuerza F: cuerpo blanco y botón negro con anillo rojo
  const sF = new THREE.Group();
  sF.add(rbox(18, 18, 18, COLORS.white, 72, 30, 0, 4));
  sF.add(holeRow(2, new THREE.Vector3(0, 0, 8), new THREE.Vector3(72, 39.2, -4), 0, 'y'));
  const plunger = new THREE.Group();
  const button = cylinder(5.2, 7, COLORS.black);
  button.rotation.z = Math.PI / 2;
  plunger.add(button);
  const redRing = mesh(new THREE.TorusGeometry(5.6, 0.9, 10, 28), plastic(COLORS.red, { emissive: 0x000000 }));
  redRing.rotation.y = Math.PI / 2;
  redRing.position.x = -2.6;
  plunger.add(redRing);
  plunger.position.set(84, 30, 0);
  plunger.userData.home = 84;
  sF.add(plunger);
  sF.userData.plunger = plunger;
  sF.userData.ring = redRing;
  P.sensor_F = sF;
  P.cable_F = cable('F', new THREE.Vector3(66, 36, 10), new THREE.Vector3(40, 58, 38));

  return P;
}

// Dirección de la vista explosionada de cada pieza
const EXPLODE = {
  chasis: [0, -20, 0], rueda_loca: [-50, -10, 0],
  motor_A: [0, 0, -45], motor_B: [0, 0, 45], rueda_A: [0, 0, -95], rueda_B: [0, 0, 95],
  hub: [0, 70, 0], cable_A: [0, 40, -30], cable_B: [0, 40, 30],
  motor_C: [30, 20, 0], garra: [80, 0, 0], cable_C: [10, 40, -30],
  sensor_D: [55, 50, 0], cable_D: [20, 50, 30], sensor_E: [45, -20, 0], cable_E: [10, 10, -40],
  sensor_F: [70, 10, 0], cable_F: [10, 30, 40]
};

export class RobotBuilder {
  constructor(container, { onStep, getLive } = {}) {
    this.container = container;
    this.onStep = onStep;
    this.getLive = getLive;
    this.step = 0;
    this.running = false;
    this.explode = 0;
    this.explodeTarget = 0;
    this.selected = null;
    this.hovered = null;
    this.anims = [];

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setClearColor(0x1b1c1f);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(this.renderer), 0.04).texture;
    this.scene.background = new THREE.Color(0x1b1c1f);

    this.camera = new THREE.PerspectiveCamera(36, 1, 1, 4000);
    this.camera.position.set(-230, 200, 250);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(20, 40, 0);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.1;
    this.controls.minDistance = 110;
    this.controls.maxDistance = 900;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; this.camTween = null; });

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x30343a, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 1.7);
    sun.position.set(-160, 320, 180);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 4;
    Object.assign(sun.shadow.camera, { left: -220, right: 220, top: 220, bottom: -220 });
    this.scene.add(sun);

    // Tapete con cuadrícula de 200 mm (una celda de la mesa del simulador)
    const floor = new THREE.Mesh(new THREE.CircleGeometry(700, 64), new THREE.MeshStandardMaterial({ color: 0xe9e7df, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(1200, 6, 0xb9b5a6, 0xcfcbbd);
    grid.position.y = 0.3;
    this.scene.add(grid);
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(170, 1, 0), 60, 0xff5a1f, 16, 10);
    this.scene.add(arrow);

    this.parts = buildParts();
    this.state = {};
    this.pickables = [];
    Object.entries(this.parts).forEach(([name, obj]) => {
      obj.visible = false;
      obj.userData.home = obj.position.clone();
      obj.userData.partName = name;
      this.scene.add(obj);
      this.state[name] = { t: 1 };
      obj.traverse((m) => {
        if (m.isMesh) {
          m.userData.partName = name;
          this.pickables.push(m);
        }
      });
    });

    this._buildOverlay();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    const el = this.renderer.domElement;
    let down = null;
    el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', (e) => {
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) this._pick(e, true);
      down = null;
    });
    el.addEventListener('pointermove', (e) => this._pick(e, false));
    el.addEventListener('pointerleave', () => this._setHover(null));

    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    this.resize();
    this.goTo(0);
    this.start();
  }

  get complete() { return this.step === BUILD_STEPS.length - 1; }

  // ---------------------------------------------------------------- capa HTML de puntos e información
  _buildOverlay() {
    const host = this.container.parentElement || this.container;
    this.overlay = document.createElement('div');
    this.overlay.className = 'hotspot-layer';
    host.appendChild(this.overlay);
    this.hotEls = HOTSPOTS.map((h) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hotspot';
      b.textContent = String(h.n);
      b.title = h.title;
      b.setAttribute('aria-label', `${h.n}. ${h.title}`);
      b.addEventListener('click', (ev) => { ev.stopPropagation(); this.select(h.id); });
      this.overlay.appendChild(b);
      return b;
    });
    this.info = document.createElement('aside');
    this.info.className = 'hotspot-info';
    this.info.hidden = true;
    host.appendChild(this.info);
  }

  select(id) {
    const h = HOTSPOTS.find((x) => x.id === id);
    this.selected = h || null;
    this.hotEls.forEach((el, i) => el.classList.toggle('is-active', HOTSPOTS[i] === h));
    this._applyHighlight();
    if (!h) { this.info.hidden = true; this.container.parentElement.classList.remove('has-info'); return; }
    this.controls.autoRotate = false;
    const target = new THREE.Vector3(...h.pos);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camTween = { t: 0, fromT: this.controls.target.clone(), toT: target, fromP: this.camera.position.clone(), toP: target.clone().addScaledVector(dir, 360) };
    const live = h.live ? '<p class="hs-live" data-live></p>' : '';
    this.info.innerHTML = `
      <header><span class="hs-num">${h.n}</span><div><strong>${h.title}</strong><span class="hs-port">Puerto ${h.port}</span></div>
      <button type="button" class="hs-close" aria-label="Cerrar">×</button></header>
      <p>${h.text}</p>${live}
      ${h.api.map((a) => `<code>${a.replace(/</g, '&lt;')}</code>`).join('')}
      <div class="hs-actions"><button type="button" class="btn btn-primary hs-try">▶ ${h.actionLabel}</button>
      <button type="button" class="btn btn-ghost hs-next">Siguiente ›</button></div>`;
    this.info.hidden = false;
    this.container.parentElement.classList.add('has-info');
    this.info.querySelector('.hs-close').addEventListener('click', () => this.select(null));
    this.info.querySelector('.hs-try').addEventListener('click', () => this.play(h.action));
    this.info.querySelector('.hs-next').addEventListener('click', () => {
      const i = HOTSPOTS.indexOf(h);
      this.select(HOTSPOTS[(i + 1) % HOTSPOTS.length].id);
    });
    this._updateLive();
  }

  _updateLive() {
    if (!this.selected || !this.selected.live || this.info.hidden) return;
    const el = this.info.querySelector('[data-live]');
    if (!el) return;
    const v = this.getLive ? this.getLive(this.selected.live) : null;
    el.textContent = v ? `Lectura en el simulador: ${v}` : '';
  }

  _pick(e, click) {
    if (!this.complete && click) return;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = this.raycaster.intersectObjects(this.pickables.filter((m) => this._visibleDeep(m)), false)[0];
    const part = hit ? hit.object.userData.partName : null;
    const hs = part ? HOTSPOTS.find((h) => h.part === part || (part === 'rueda_A' && h.id === 'ruedas') || (part === 'motor_C' && h.id === 'C')) : null;
    if (click) {
      if (hs) this.select(hs.id);
      return;
    }
    if (this.complete) this._setHover(hs ? hs.part : null);
  }

  _visibleDeep(m) {
    let o = m;
    while (o) { if (!o.visible) return false; o = o.parent; }
    return true;
  }

  _setHover(part) {
    if (this.hovered === part) return;
    this.hovered = part;
    this.renderer.domElement.style.cursor = part ? 'pointer' : '';
    this._applyHighlight();
  }

  // Emisivo: naranja = pieza nueva del paso; azul = pieza seleccionada o bajo el mouse
  _applyHighlight() {
    const fresh = new Set(this.complete ? [] : BUILD_STEPS[this.step].parts);
    const sel = this.selected ? this.selected.part : null;
    Object.entries(this.parts).forEach(([name, obj]) => {
      let color = null;
      let k = 0;
      if (fresh.has(name)) { color = 0xff7a1a; k = 0.22; }
      if (name === this.hovered || (sel && (name === sel || (sel === 'garra' && name === 'motor_C')))) { color = 0x3794ff; k = name === sel ? 0.35 : 0.2; }
      obj.traverse((m) => {
        if (!m.isMesh || !m.material || !m.material.emissive || m.userData.noHighlight || m.material === HOLE_MAT) return;
        if (m.userData.baseEmissive === undefined) {
          m.userData.baseEmissive = m.material.emissive.getHex();
          m.userData.baseIntensity = m.material.emissiveIntensity;
        }
        m.material.emissive.setHex(color === null ? m.userData.baseEmissive : color);
        m.material.emissiveIntensity = color === null ? m.userData.baseIntensity : k;
      });
    });
  }

  // ---------------------------------------------------------------- animaciones de prueba
  play(action) {
    this.anims = this.anims.filter((a) => a.action !== action);
    this.anims.push({ action, t: 0, dur: action === 'color' ? 3.2 : 2.2 });
  }

  _runAnims(dt) {
    const P = this.parts;
    this.anims = this.anims.filter((a) => {
      a.t += dt;
      const u = Math.min(1, a.t / a.dur);
      const wave = Math.sin(u * Math.PI);
      if (a.action === 'drive' || a.action === 'turn') {
        const w = dt * 9 * wave;
        P.rueda_A.userData.spin.rotation.z -= a.action === 'turn' ? -w : w;
        P.rueda_B.userData.spin.rotation.z -= w;
      } else if (a.action === 'claw') {
        const close = u < 0.5 ? u * 2 : (1 - u) * 2;
        P.garra.userData.jaws.forEach((j) => { j.rotation.y = j.userData.side * close * 0.32; });
      } else if (a.action === 'sonar') {
        const cone = P.sensor_D.userData.cone;
        cone.material.opacity = 0.22 * wave;
        cone.scale.set(0.3 + u * 0.7, 0.3 + u * 0.7, 0.3 + u * 0.7);
        cone.position.x = 82 + 210 * (0.3 + u * 0.7);
        P.sensor_D.userData.eyes.forEach((s, i) => { s.material.emissiveIntensity = 0.25 + 1.4 * Math.max(0, Math.sin(u * 14 - i * 0.6)); });
      } else if (a.action === 'color') {
        const palette = [0x1d6fd8, 0xf5c400, 0xd7262e, 0x1f9d4c, 0xffffff];
        const c = palette[Math.min(palette.length - 1, Math.floor(u * palette.length))];
        P.sensor_E.userData.lens.material.emissive.setHex(c);
        P.sensor_E.userData.spot.material.color.setHex(c);
        P.sensor_E.userData.spot.material.opacity = 0.6;
      } else if (a.action === 'press') {
        const pl = P.sensor_F.userData.plunger;
        const pressed = wave;
        pl.position.x = pl.userData.home - pressed * 4;
        P.sensor_F.userData.ring.material.emissive.setHex(0xff2020);
        P.sensor_F.userData.ring.material.emissiveIntensity = pressed;
      } else if (a.action === 'matrix') {
        const frame = Math.floor(u * 6);
        const shapes = [
          [1, 3, 5, 9, 10, 14, 16, 17, 18], [6, 7, 8, 11, 13, 16, 17, 18], [2, 7, 10, 11, 12, 13, 14, 17, 22],
          [0, 4, 6, 8, 12, 16, 18, 20, 24], [6, 8, 10, 11, 12, 13, 14, 16, 17, 18, 22], [1, 3, 5, 9, 10, 14, 16, 17, 18]
        ];
        const on = new Set(shapes[Math.min(5, frame)]);
        P.hub.userData.matrix.forEach((px) => {
          const [i, j] = px.userData.pixel;
          const lit = on.has(i * 5 + j);
          px.material.color.setHex(lit ? COLORS.matrixOn : COLORS.matrixOff);
          px.material.emissive.setHex(lit ? 0xffffff : 0x000000);
          px.material.emissiveIntensity = lit ? 0.9 : 0;
        });
      }
      if (u >= 1) {
        if (a.action === 'sonar') P.sensor_D.userData.cone.material.opacity = 0;
        if (a.action === 'color') { P.sensor_E.userData.lens.material.emissive.setHex(0xffffff); P.sensor_E.userData.spot.material.color.setHex(0xffffff); P.sensor_E.userData.spot.material.opacity = 0.35; }
        if (a.action === 'press') { P.sensor_F.userData.ring.material.emissiveIntensity = 0; P.sensor_F.userData.plunger.position.x = 84; }
        if (a.action === 'claw') P.garra.userData.jaws.forEach((j) => { j.rotation.y = 0; });
        return false;
      }
      return true;
    });
  }

  // ---------------------------------------------------------------- API usada por la app
  resize() {
    const w = this.container.clientWidth || 600;
    const h = this.container.clientHeight || 400;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  goTo(index) {
    this.step = Math.max(0, Math.min(BUILD_STEPS.length - 1, index));
    const visible = new Set();
    BUILD_STEPS.forEach((s, i) => { if (i <= this.step) s.parts.forEach((p) => visible.add(p)); });
    Object.entries(this.parts).forEach(([name, obj]) => {
      const show = visible.has(name);
      if (show && !obj.visible) {
        obj.visible = true;
        this.state[name] = { t: 0 };
      } else if (!show) {
        obj.visible = false;
      }
    });
    if (!this.complete) {
      this.select(null);
      this.explodeTarget = 0;
    }
    this.overlay.classList.toggle('is-on', this.complete);
    this._applyHighlight();
    if (this.onStep) this.onStep(this.step, BUILD_STEPS[this.step]);
  }

  next() { this.goTo(this.step + 1); }
  prev() { this.goTo(this.step - 1); }

  toggleRotate() {
    this.controls.autoRotate = !this.controls.autoRotate;
    return this.controls.autoRotate;
  }

  toggleExplode() {
    this.explodeTarget = this.explodeTarget > 0 ? 0 : 1;
    // Vuelve a la vista general para ver todas las piezas separadas
    this.camTween = { t: 0, fromT: this.controls.target.clone(), toT: new THREE.Vector3(20, 50, 0), fromP: this.camera.position.clone(), toP: new THREE.Vector3(-300, 260, 330) };
    return this.explodeTarget > 0;
  }

  start() {
    if (this.running) return;
    this.running = true;
    let last = performance.now();
    let liveAcc = 0;
    const tmp = new THREE.Vector3();
    const tick = (now) => {
      if (!this.running) return;
      const dt = Math.min(0.05, ((now || performance.now()) - last) / 1000);
      last = now || performance.now();
      this.explode += (this.explodeTarget - this.explode) * Math.min(1, dt * 6);
      Object.entries(this.parts).forEach(([name, obj]) => {
        const st = this.state[name];
        if (!obj.visible) return;
        if (st.t < 1) st.t = Math.min(1, st.t + dt * 1.9);
        // caída con pequeño rebote (encaje de la pieza)
        const t = st.t;
        const drop = t < 0.7 ? 1 - (t / 0.7) ** 2 : -Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.04;
        const ex = EXPLODE[name] || [0, 0, 0];
        obj.position.set(
          obj.userData.home.x + ex[0] * this.explode,
          obj.userData.home.y + drop * 140 + ex[1] * this.explode,
          obj.userData.home.z + ex[2] * this.explode
        );
      });
      this._runAnims(dt);
      if (this.camTween) {
        const c = this.camTween;
        c.t = Math.min(1, c.t + dt * 2.2);
        const e = 1 - (1 - c.t) ** 3;
        this.controls.target.lerpVectors(c.fromT, c.toT, e);
        this.camera.position.lerpVectors(c.fromP, c.toP, e);
        if (c.t >= 1) this.camTween = null;
      }
      this.controls.update();
      // Posición en pantalla de los puntos interactivos
      if (this.complete) {
        const w = this.renderer.domElement.clientWidth;
        const h = this.renderer.domElement.clientHeight;
        HOTSPOTS.forEach((hs, i) => {
          const ex = EXPLODE[hs.part] || [0, 0, 0];
          tmp.set(hs.pos[0] + ex[0] * this.explode, hs.pos[1] + ex[1] * this.explode, hs.pos[2] + ex[2] * this.explode).project(this.camera);
          const el = this.hotEls[i];
          el.style.transform = `translate(${((tmp.x + 1) / 2) * w - 11}px, ${((1 - tmp.y) / 2) * h - 11}px)`;
          el.hidden = tmp.z > 1;
        });
      }
      liveAcc += dt;
      if (liveAcc > 0.25) { liveAcc = 0; this._updateLive(); }
      this.renderer.render(this.scene, this.camera);
      this.raf = requestAnimationFrame(tick);
    };
    tick();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }
}
