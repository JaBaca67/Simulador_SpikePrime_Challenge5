// Visor de armado 3D del robot del Challenge #5 (modelo propio, simplificado).
// Las medidas coinciden con el simulador: rueda Ø56 mm, trocha 112 mm, sensores de
// color a 60 mm, ultrasónico a 72 mm, fuerza a 84 mm y centro de la garra a 110 mm.
// Unidades: milímetros. Ejes: +x adelante, +y arriba, +z derecha del robot.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const OFFICIAL_URL = 'https://education.lego.com/en-us/product-resources/spike-prime/downloads/building-instructions';

const COLORS = {
  hubYellow: 0xffd500,
  hubWhite: 0xf6f5f0,
  motorWhite: 0xeeeeea,
  rotor: 0x9aa3ad,
  azure: 0x1e88c7,
  beam: 0x1c86b8,
  black: 0x24272c,
  tire: 0x1a1b1e,
  rim: 0xb8bec6,
  sensorBlack: 0x2b2f36,
  eye: 0xe9eef3,
  red: 0xd7262e,
  cable: 0x2a2a2a,
  matrixOn: 0xfff3a8,
  matrixOff: 0xd9d6c9
};

// Pasos de armado: piezas que agrega cada paso y explicación para el estudiante
export const BUILD_STEPS = [
  {
    title: 'Chasis y rueda loca',
    parts: ['chasis', 'rueda_loca'],
    text: 'Las vigas forman la base del robot. La rueda loca trasera (bola) lo mantiene estable sin frenar los giros.',
    port: null
  },
  {
    title: 'Motores grandes A y B',
    parts: ['motor_A', 'motor_B'],
    text: 'Dos motores grandes a cada lado son la tracción diferencial: si giran igual el robot avanza; si giran opuestos, gira en el sitio.',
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
    text: 'El motor mediano abre y cierra la garra. Ángulos positivos cierran; negativos abren. El centro de la garra queda 110 mm delante del centro del robot.',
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
    title: 'Robot completo',
    parts: ['etiquetas'],
    text: 'Así queda el robot que controla el simulador. Gíralo con el mouse para ver dónde está cada sensor y a qué puerto se conecta.',
    port: 'A–F'
  }
];

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...opts });
}

function box(w, h, d, color, x, y, z, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cyl(r, h, color, opts) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 32), mat(color, opts));
  m.castShadow = true;
  return m;
}

function textSprite(text, bg = '#111827', fg = '#ffffff', size = 64) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  const r = 28;
  g.beginPath();
  g.moveTo(r, 8); g.lineTo(256 - r, 8); g.quadraticCurveTo(248, 8, 248, r + 8);
  g.lineTo(248, 120 - r); g.quadraticCurveTo(248, 120, 256 - r, 120);
  g.lineTo(r, 120); g.quadraticCurveTo(8, 120, 8, 120 - r);
  g.lineTo(8, r + 8); g.quadraticCurveTo(8, 8, r, 8);
  g.fill();
  g.fillStyle = fg;
  g.font = `bold ${size}px Segoe UI, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(28, 14, 1);
  s.renderOrder = 10;
  return s;
}

function liftarm(len, x, y, z, alongZ = false) {
  const g = new THREE.Group();
  const beam = box(alongZ ? 7 : len, 7, alongZ ? len : 7, COLORS.beam, 0, 0, 0);
  g.add(beam);
  const holes = Math.floor(len / 8);
  for (let i = 0; i < holes; i += 1) {
    const h = cyl(2.4, 7.4, 0x0b2a3a);
    const off = -len / 2 + 4 + i * 8;
    // Agujeros Technic: perpendiculares a la viga, en el plano horizontal
    if (alongZ) {
      h.position.set(0, 0, off);
      h.rotation.z = Math.PI / 2;
    } else {
      h.position.set(off, 0, 0);
      h.rotation.x = Math.PI / 2;
    }
    g.add(h);
  }
  g.position.set(x, y, z);
  return g;
}

// Puntos de conexión de los puertos del hub (lado izquierdo z<0: A C E; derecho z>0: B D F)
const HUB = { x: -6, y: 76, len: 88, wid: 56, hgt: 32 };
const PORT_POS = {
  A: new THREE.Vector3(HUB.x - 28, HUB.y - 6, -HUB.wid / 2 - 1),
  C: new THREE.Vector3(HUB.x, HUB.y - 6, -HUB.wid / 2 - 1),
  E: new THREE.Vector3(HUB.x + 28, HUB.y - 6, -HUB.wid / 2 - 1),
  B: new THREE.Vector3(HUB.x - 28, HUB.y - 6, HUB.wid / 2 + 1),
  D: new THREE.Vector3(HUB.x, HUB.y - 6, HUB.wid / 2 + 1),
  F: new THREE.Vector3(HUB.x + 28, HUB.y - 6, HUB.wid / 2 + 1)
};

function cable(port, to, mid) {
  const from = PORT_POS[port];
  const side = from.z < 0 ? -1 : 1;
  const pts = [
    from,
    new THREE.Vector3(from.x, from.y - 4, from.z + side * 10),
    mid || new THREE.Vector3((from.x + to.x) / 2, (from.y + to.y) / 2 + 6, from.z + side * 14),
    to
  ];
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 2.2, 10, false), mat(COLORS.cable, { roughness: 0.8 }));
  const g = new THREE.Group();
  g.add(tube);
  const plug = box(8, 6, 4, COLORS.black, from.x, from.y, from.z);
  g.add(plug);
  return g;
}

function buildParts() {
  const P = {};

  // Chasis: vigas laterales y travesaños bajo el hub
  const chasis = new THREE.Group();
  chasis.add(liftarm(136, -6, 20, -22));
  chasis.add(liftarm(136, -6, 20, 22));
  chasis.add(liftarm(56, -62, 20, 0, true));
  chasis.add(liftarm(56, 50, 20, 0, true));
  chasis.add(box(120, 4, 40, COLORS.beam, -6, 15, 0, { roughness: 0.7 }));
  P.chasis = chasis;

  const caster = new THREE.Group();
  caster.add(box(20, 14, 20, COLORS.black, -66, 9, 0));
  const ball = new THREE.Mesh(new THREE.SphereGeometry(7, 24, 16), mat(0xc9ced6, { metalness: 0.7, roughness: 0.25 }));
  ball.position.set(-66, 7, 0);
  caster.add(ball);
  P.rueda_loca = caster;

  // Motores grandes (cuerpo blanco + rotor gris)
  ['A', 'B'].forEach((name) => {
    const s = name === 'A' ? -1 : 1;
    const g = new THREE.Group();
    g.add(box(64, 40, 22, COLORS.motorWhite, -4, 36, s * 36));
    const rotor = cyl(12, 4, COLORS.rotor);
    rotor.rotation.x = Math.PI / 2;
    rotor.position.set(0, 28, s * 48);
    g.add(rotor);
    const tag = textSprite(name, '#0b5ed7');
    tag.position.set(-4, 64, s * 40);
    tag.scale.set(16, 8, 1);
    g.add(tag);
    P[`motor_${name}`] = g;

    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(22, 6.5, 16, 40), mat(COLORS.tire, { roughness: 0.9 }));
    tire.position.set(0, 28, s * 56);
    wheel.add(tire);
    const rim = cyl(17, 12, COLORS.rim);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 28, s * 56);
    wheel.add(rim);
    for (let k = 0; k < 6; k += 1) {
      const hole = cyl(2.6, 12.4, 0x6b7280);
      hole.rotation.x = Math.PI / 2;
      const a = (k / 6) * Math.PI * 2;
      hole.position.set(Math.cos(a) * 9, 28 + Math.sin(a) * 9, s * 56);
      wheel.add(hole);
    }
    P[`rueda_${name}`] = wheel;
  });

  // Hub: marco amarillo, cara blanca, matriz 5×5, botón y puertos rotulados
  const hub = new THREE.Group();
  hub.add(box(HUB.len, HUB.hgt, HUB.wid, COLORS.hubYellow, HUB.x, HUB.y, 0));
  hub.add(box(HUB.len - 6, 3, HUB.wid - 6, COLORS.hubWhite, HUB.x, HUB.y + HUB.hgt / 2 + 1, 0));
  const lit = new Set([2, 6, 8, 10, 12, 14, 17, 22]);
  for (let i = 0; i < 5; i += 1) {
    for (let j = 0; j < 5; j += 1) {
      const on = lit.has(j * 5 + (4 - i));
      const px = box(5, 1.4, 5, on ? COLORS.matrixOn : COLORS.matrixOff, HUB.x + 8 + (i - 2) * 7.5, HUB.y + HUB.hgt / 2 + 3, (j - 2) * 7.5,
        on ? { emissive: 0xffe066, emissiveIntensity: 0.6 } : {});
      hub.add(px);
    }
  }
  const btn = cyl(6, 2, 0xc7c9cc);
  btn.position.set(HUB.x - 28, HUB.y + HUB.hgt / 2 + 3, 0);
  hub.add(btn);
  Object.entries(PORT_POS).forEach(([name, p]) => {
    hub.add(box(12, 8, 2, 0x1f2328, p.x, p.y, p.z));
    const t = textSprite(name, '#1f2328', '#ffd500', 72);
    t.position.set(p.x, p.y + 8, p.z + (p.z < 0 ? -4 : 4));
    t.scale.set(10, 5, 1);
    hub.add(t);
  });
  P.hub = hub;

  P.cable_A = cable('A', new THREE.Vector3(-20, 50, -40));
  P.cable_B = cable('B', new THREE.Vector3(-20, 50, 40));

  // Motor mediano C y garra
  const motorC = new THREE.Group();
  motorC.add(box(34, 26, 30, COLORS.motorWhite, 52, 40, 0));
  const rotorC = cyl(8, 3, COLORS.rotor);
  rotorC.rotation.z = Math.PI / 2;
  rotorC.position.set(70, 40, 0);
  motorC.add(rotorC);
  P.motor_C = motorC;
  const garra = new THREE.Group();
  [-1, 1].forEach((s) => {
    garra.add(box(56, 6, 6, COLORS.black, 96, 24, s * 24));
    garra.add(box(6, 6, 14, COLORS.black, 124, 24, s * 18));
    garra.add(box(30, 4, 6, COLORS.black, 76, 32, s * 14));
  });
  garra.add(box(6, 10, 54, COLORS.black, 68, 26, 0));
  P.garra = garra;
  P.cable_C = cable('C', new THREE.Vector3(40, 46, -14));

  // Sensor ultrasónico D (dos "ojos")
  const sD = new THREE.Group();
  sD.add(box(16, 24, 56, COLORS.sensorBlack, 72, 64, 0));
  [-1, 1].forEach((s) => {
    const eye = cyl(9, 6, COLORS.eye, { emissive: 0x7dd3fc, emissiveIntensity: 0.35 });
    eye.rotation.z = Math.PI / 2;
    eye.position.set(82, 64, s * 14);
    sD.add(eye);
    const pupil = cyl(4.5, 6.5, 0x111827);
    pupil.rotation.z = Math.PI / 2;
    pupil.position.set(82.5, 64, s * 14);
    sD.add(pupil);
  });
  P.sensor_D = sD;
  P.cable_D = cable('D', new THREE.Vector3(64, 70, 22));

  // Sensor de color E (mira al piso)
  const sE = new THREE.Group();
  sE.add(box(22, 20, 22, COLORS.sensorBlack, 60, 14, 0));
  const lens = cyl(6, 3, 0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.8 });
  lens.position.set(60, 3.5, 0);
  sE.add(lens);
  const beamE = new THREE.Mesh(new THREE.ConeGeometry(9, 3, 24, 1, true), mat(0xfff7cc, { transparent: true, opacity: 0.35, emissive: 0xfff3a8, emissiveIntensity: 0.5 }));
  beamE.position.set(60, 1.5, 0);
  sE.add(beamE);
  P.sensor_E = sE;
  P.cable_E = cable('E', new THREE.Vector3(50, 22, -12), new THREE.Vector3(30, 40, -36));

  // Sensor de fuerza F (botón frontal)
  const sF = new THREE.Group();
  sF.add(box(18, 18, 18, 0xdfe3e8, 74, 30, 0));
  const plunger = cyl(5, 10, COLORS.red);
  plunger.rotation.z = Math.PI / 2;
  plunger.position.set(86, 30, 0);
  sF.add(plunger);
  P.sensor_F = sF;
  P.cable_F = cable('F', new THREE.Vector3(66, 34, 8), new THREE.Vector3(40, 56, 36));

  // Etiquetas finales con la posición de cada sensor
  const labels = new THREE.Group();
  [['D · 72 mm', 82, 92, 0, '#0369a1'], ['E · 60 mm', 60, -14, 0, '#a16207'], ['F · 84 mm', 100, 40, 0, '#b91c1c'], ['C · garra 110 mm', 124, 8, 0, '#374151']]
    .forEach(([t, x, y, z, bg]) => {
      const s = textSprite(t, bg, '#ffffff', 40);
      s.position.set(x, y, z);
      s.scale.set(40, 20, 1);
      labels.add(s);
    });
  P.etiquetas = labels;

  return P;
}

export class RobotBuilder {
  constructor(container, { onStep } = {}) {
    this.container = container;
    this.onStep = onStep;
    this.step = 0;
    this.running = false;
    this.autoRotate = true;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x1b1c1f);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 1, 4000);
    this.camera.position.set(-230, 210, 260);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(20, 40, 0);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 1.2;
    this.controls.minDistance = 140;
    this.controls.maxDistance = 900;
    this.controls.addEventListener('start', () => { this.controls.autoRotate = false; });

    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x3b3f46, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-150, 300, 200);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -200, right: 200, top: 200, bottom: -200 });
    this.scene.add(sun);

    // Tapete con cuadrícula de 200 mm (una celda de la mesa del simulador)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), mat(0xe9e7df, { roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const grid = new THREE.GridHelper(1200, 6, 0xb9b5a6, 0xcfcbbd);
    grid.position.y = 0.3;
    this.scene.add(grid);
    const arrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(150, 1, 0), 60, 0xff5a1f, 16, 10);
    this.scene.add(arrow);

    this.parts = buildParts();
    this.state = {};
    Object.entries(this.parts).forEach(([name, obj]) => {
      obj.visible = false;
      obj.userData.home = obj.position.clone();
      this.scene.add(obj);
      this.state[name] = { t: 1 };
    });

    this._resize = () => this.resize();
    window.addEventListener('resize', this._resize);
    this.resize();
    this.goTo(0);
    this.start();
  }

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
    const fresh = new Set(BUILD_STEPS[this.step].parts);
    Object.entries(this.parts).forEach(([name, obj]) => {
      const show = visible.has(name);
      if (show && !obj.visible) {
        obj.visible = true;
        this.state[name] = { t: 0 };
      } else if (!show) {
        obj.visible = false;
      }
      // Resalta las piezas del paso actual
      obj.traverse((m) => {
        // Guardar el emisivo original una sola vez (ojo: 0x000000 es un valor válido)
        if (m.isMesh && m.material && m.material.emissive && m.userData.baseEmissive === undefined) {
          m.userData.baseEmissive = m.material.emissive.getHex();
          m.userData.baseIntensity = m.material.emissiveIntensity;
        }
        if (m.isMesh && m.material && m.material.emissive) {
          const hi = fresh.has(name) && this.step < BUILD_STEPS.length - 1;
          m.material.emissive.setHex(hi ? 0xff7a1a : m.userData.baseEmissive);
          m.material.emissiveIntensity = hi ? 0.28 : m.userData.baseIntensity;
        }
      });
    });
    if (this.onStep) this.onStep(this.step, BUILD_STEPS[this.step]);
  }

  next() { this.goTo(this.step + 1); }
  prev() { this.goTo(this.step - 1); }

  toggleRotate() {
    this.controls.autoRotate = !this.controls.autoRotate;
    return this.controls.autoRotate;
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      Object.entries(this.parts).forEach(([name, obj]) => {
        const st = this.state[name];
        if (obj.visible && st.t < 1) {
          st.t = Math.min(1, st.t + 0.035);
          const e = 1 - Math.pow(1 - st.t, 3);
          obj.position.set(obj.userData.home.x, obj.userData.home.y + (1 - e) * 140, obj.userData.home.z);
        }
      });
      this.controls.update();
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
