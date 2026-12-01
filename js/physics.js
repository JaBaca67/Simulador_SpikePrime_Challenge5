(function (root) {
  'use strict';

  const DIR_ANGLES = {
    este: 0,
    sur: Math.PI / 2,
    oeste: Math.PI,
    norte: -Math.PI / 2
  };

  function normalizeAngleDiff(target, current) {
    let diff = target - current;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
  }

  // Montaje de sensores del Challenge #5 (en celdas de 200 mm). Debe coincidir con python-engine.js.
  const SENSOR_GEOMETRY = {
    cellMm: 200,
    forceTip: 0.42,
    distOffset: 0.36,
    colorOffset: 0.30,
    grabOffset: 0.55,
    compRadius: 0.15,
    contactTol: 0.05,
    distMinMm: 40,
    distMaxMm: 2000
  };

  // Réplica en JS de los sensores simulados en Python: permite ver las lecturas en vivo
  // mientras se editan los obstáculos, antes de ejecutar el programa.
  function computeSensorsC5(sc, rover, comps) {
    const G = SENSOR_GEOMETRY;
    const half = sc.obstacleHalf ?? 0.46;
    const boxes = sc.obstacles.map(([r, c]) => [c - half, r - half, c + half, r + half]);
    const ca = Math.cos(rover.angle);
    const sa = Math.sin(rover.angle);
    const fwd = (off) => [rover.x + ca * off, rover.y + sa * off];

    // Ultrasónico (slab ray-AABB + rayo-círculo)
    const [ox, oy] = fwd(G.distOffset);
    let best = null;
    boxes.forEach((b) => {
      let tmin = -1e9;
      let tmax = 1e9;
      const axes = [[ox, ca, b[0], b[2]], [oy, sa, b[1], b[3]]];
      for (const [o, d, lo, hi] of axes) {
        if (Math.abs(d) < 1e-9) {
          if (o < lo || o > hi) return;
        } else {
          let t1 = (lo - o) / d;
          let t2 = (hi - o) / d;
          if (t1 > t2) [t1, t2] = [t2, t1];
          tmin = Math.max(tmin, t1);
          tmax = Math.min(tmax, t2);
          if (tmin > tmax) return;
        }
      }
      if (tmax < 0) return;
      const t = Math.max(0, tmin);
      if (best === null || t < best) best = t;
    });
    comps.forEach((c) => {
      if (c.state === 'a bordo') return;
      const fx = ox - c.x;
      const fy = oy - c.y;
      const bq = fx * ca + fy * sa;
      const cq = fx * fx + fy * fy - G.compRadius * G.compRadius;
      const disc = bq * bq - cq;
      if (disc < 0) return;
      const s = Math.sqrt(disc);
      let t = -bq - s;
      if (t < 0) t = -bq + s >= 0 ? 0 : null;
      if (t !== null && (best === null || t < best)) best = t;
    });
    if (sc.sonarSeesWalls !== false) {
      const tx = ca > 1e-9 ? (sc.cols + 0.5 - ox) / ca : ca < -1e-9 ? (0.5 - ox) / ca : 1e9;
      const ty = sa > 1e-9 ? (sc.rows + 0.5 - oy) / sa : sa < -1e-9 ? (0.5 - oy) / sa : 1e9;
      const tw = Math.max(0, Math.min(tx, ty));
      if (best === null || tw < best) best = tw;
    }
    let distMm = -1;
    if (best !== null) {
      const mm = best * G.cellMm;
      distMm = mm < G.distMinMm || mm > G.distMaxMm ? -1 : Math.round(mm);
    }

    // Color (marca bajo el sensor)
    const [px, py] = fwd(G.colorOffset);
    let color = sc.floorColor || 'black';
    if (px < 0.5 || px > sc.cols + 0.5 || py < 0.5 || py > sc.rows + 0.5) {
      color = 'black';
    } else {
      const marks = sc.marks || [];
      for (let i = marks.length - 1; i >= 0; i -= 1) {
        const m = marks[i];
        if (Math.abs(px - m.col) <= (m.w ?? 1) / 2 && Math.abs(py - m.row) <= (m.h ?? 1) / 2) {
          color = m.color;
          break;
        }
      }
    }

    // Fuerza (punta frontal)
    const [tx, ty] = fwd(G.forceTip);
    let gap = 1e9;
    boxes.forEach((b) => {
      const ddx = Math.max(b[0] - tx, 0, tx - b[2]);
      const ddy = Math.max(b[1] - ty, 0, ty - b[3]);
      gap = Math.min(gap, Math.hypot(ddx, ddy));
    });
    comps.forEach((c) => {
      if (c.state === 'disponible' || c.state === 'suelta') {
        gap = Math.min(gap, Math.max(0, Math.hypot(tx - c.x, ty - c.y) - G.compRadius));
      }
    });
    gap = Math.min(gap, Math.max(0, Math.min(tx - 0.5, sc.cols + 0.5 - tx, ty - 0.5, sc.rows + 0.5 - ty)));
    const forceDn = gap > G.contactTol ? 0 : Math.round(30 + 70 * (1 - Math.max(0, gap) / G.contactTol));

    return { distMm, color, forceDn, rayLen: best };
  }

  class PhysicsWorld {
    constructor(scenario, initialState) {
      this.scenario = scenario;
      this.particles = [];
      this.shockwaves = [];
      this.impactCell = null;
      this.impactAlpha = 0;
      this.modulePosVisual = { x: scenario.modulePos[1], y: scenario.modulePos[0] };
      this.moduleState = initialState.moduleState;
      this.visited = [[initialState.row, initialState.col]];
      this.sonarCm = 0;
      this.gyroDeg = 0;
      this.rover = {
        x: initialState.col,
        y: initialState.row,
        vx: 0,
        vy: 0,
        angle: DIR_ANGLES[initialState.heading] ?? 0,
        targetAngle: DIR_ANGLES[initialState.heading] ?? 0,
        angularVel: 0,
        wheelPhase: 0,
        mass: 1.8,
        speed: 0,
        acceleration: 0,
        radius: 0.34
      };
      this.claw = {
        extension: 0.08,
        targetExtension: 0.08,
        jawOpen: 0.9,
        targetJawOpen: 0.9,
        extVel: 0,
        jawVel: 0
      };
      this.activeAnim = null;
      this.manualCollisionCooldown = 0;
      this.abortRequested = false;
      this.c5 = Boolean(scenario.challenge5);
      this.comps = [];
      this.trail = [];
      this.sensors = { distMm: -1, color: 'black', forceDn: 0, t: 0, rayLen: null };
      this.sonarCm = this.computeSonarCm();
      this._resetC5(scenario);
    }

    _resetC5(scenario) {
      this.c5 = Boolean(scenario.challenge5);
      this.comps = (scenario.components || []).map((c) => ({
        id: c.id,
        label: c.label,
        x: c.col,
        y: c.row,
        state: 'disponible'
      }));
      this.trail = [[this.rover.x, this.rover.y]];
      this.sensors.t = 0;
      this.refreshSensors();
    }

    // Recalcula las lecturas de sensores con el estado actual (se usa al editar el escenario).
    refreshSensors() {
      if (!this.c5) return;
      const s = computeSensorsC5(this.scenario, this.rover, this.comps);
      this.sensors.distMm = s.distMm;
      this.sensors.color = s.color;
      this.sensors.forceDn = s.forceDn;
      this.sensors.rayLen = s.rayLen;
      this.sonarCm = s.distMm >= 0 ? s.distMm / 10 : -1;
    }

    // Detener: corta la animación en curso y deja el robot donde está.
    abort() {
      this.abortRequested = true;
    }

    computeSonarCm() {
      const sc = this.scenario;
      const dx = Math.cos(this.rover.angle);
      const dy = Math.sin(this.rover.angle);
      const stepCells = 0.04;
      const maxCells = Math.max(sc.rows, sc.cols) * 1.5;

      for (let t = 0.25; t <= maxCells; t += stepCells) {
        const px = this.rover.x + dx * t;
        const py = this.rover.y + dy * t;
        if (px < 0.5 || px > sc.cols + 0.5 || py < 0.5 || py > sc.rows + 0.5) {
          return Math.max(0, Math.round((t - 0.25) * 20));
        }
        const cr = Math.round(py);
        const cc = Math.round(px);
        const hitObs = sc.obstacles.some(([or, oc]) => or === cr && oc === cc && Math.abs(px - cc) <= 0.46 && Math.abs(py - cr) <= 0.46);
        if (hitObs) {
          return Math.max(0, Math.round((t - 0.25) * 20));
        }
      }
      return Math.round(maxCells * 20);
    }

    reset(scenario, state) {
      this.timeline = null;
      this.scenario = scenario;
      this.particles = [];
      this.shockwaves = [];
      this.impactCell = null;
      this.impactAlpha = 0;
      this.activeAnim = null;
      this.manualCollisionCooldown = 0;
      this.abortRequested = false;
      this.snapToState(state, scenario);
      this._resetC5(this.scenario);
    }

    snapToState(state, scenario) {
      this.scenario = scenario || this.scenario;
      this.rover.x = state.col;
      this.rover.y = state.row;
      this.rover.vx = 0;
      this.rover.vy = 0;
      this.rover.angularVel = 0;
      this.rover.speed = 0;
      this.rover.acceleration = 0;
      const headingAngle = DIR_ANGLES[state.heading || 'este'] ?? 0;
      this.rover.angle = headingAngle;
      this.rover.targetAngle = headingAngle;
      this.rover.mass = state.moduleState === 'a bordo' ? 2.9 : 1.8;
      this.moduleState = state.moduleState;
      this.visited = state.visited.map((p) => [p[0], p[1]]);
      this.gyroDeg = Math.round((this.rover.angle * 180) / Math.PI);
      this.sonarCm = this.computeSonarCm();

      if (state.moduleState === 'disponible') {
        this.modulePosVisual = { x: this.scenario.modulePos[1], y: this.scenario.modulePos[0] };
      } else if (state.moduleState === 'entregado') {
        this.modulePosVisual = { x: this.scenario.deliveryPos[1], y: this.scenario.deliveryPos[0] };
      } else {
        this.modulePosVisual = { x: this.rover.x, y: this.rover.y };
      }

      if (state.clawState === 'sujetando') {
        this.claw.extension = 0.38;
        this.claw.targetExtension = 0.38;
        this.claw.jawOpen = 0.28;
        this.claw.targetJawOpen = 0.28;
      } else if (state.clawState === 'cerrada') {
        this.claw.extension = 0.08;
        this.claw.targetExtension = 0.08;
        this.claw.jawOpen = 0.05;
        this.claw.targetJawOpen = 0.05;
      } else {
        this.claw.extension = 0.08;
        this.claw.targetExtension = 0.08;
        this.claw.jawOpen = 0.9;
        this.claw.targetJawOpen = 0.9;
      }
    }

    spawnImpact(x, y, color) {
      this.shockwaves.push({ x, y, radius: 0.1, maxRadius: 0.95, alpha: 1, color });
      for (let i = 0; i < 16; i += 1) {
        const ang = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.3;
        const spd = 1.4 + Math.random() * 2.4;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 0.45 + Math.random() * 0.35,
          maxLife: 0.8,
          size: 2 + Math.random() * 2.5,
          color
        });
      }
    }

    stepPhysics(dt) {
      const clampedDt = Math.min(dt, 0.05);

      if (!this.activeAnim || (!this.activeAnim.isManual && !this.activeAnim.hasDirectAngle)) {
        const angleDiff = normalizeAngleDiff(this.rover.targetAngle, this.rover.angle);
        this.rover.angle += angleDiff * Math.min(1, clampedDt * 14);
      }

      if (!this.activeAnim || !this.activeAnim.hasDirectClaw) {
        const k = 95;
        const c = 15;
        const extAcc = (this.claw.targetExtension - this.claw.extension) * k - this.claw.extVel * c;
        this.claw.extVel += extAcc * clampedDt;
        this.claw.extension = Math.max(0, Math.min(1.15, this.claw.extension + this.claw.extVel * clampedDt));

        const jawAcc = (this.claw.targetJawOpen - this.claw.jawOpen) * k - this.claw.jawVel * c;
        this.claw.jawVel += jawAcc * clampedDt;
        this.claw.jawOpen = Math.max(0, Math.min(1.1, this.claw.jawOpen + this.claw.jawVel * clampedDt));
      }

      if (this.activeAnim && this.activeAnim.update) {
        this.activeAnim.update(clampedDt);
      }

      const instSpeed = Math.hypot(this.rover.vx, this.rover.vy);
      this.rover.speed = instSpeed;
      if (!this.activeAnim || !this.activeAnim.hasDirectWheel) {
        this.rover.wheelPhase += instSpeed * clampedDt * 10;
      }

      if (this.moduleState === 'a bordo') {
        const offset = 0.28 + this.claw.extension * 0.24;
        this.modulePosVisual.x = this.rover.x + Math.cos(this.rover.angle) * offset;
        this.modulePosVisual.y = this.rover.y + Math.sin(this.rover.angle) * offset;
      }

      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        p.vx *= 0.92;
        p.vy *= 0.92;
        p.life -= clampedDt;
        if (p.life <= 0) this.particles.splice(i, 1);
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i -= 1) {
        const sw = this.shockwaves[i];
        sw.radius += clampedDt * 2.2;
        sw.alpha -= clampedDt * 1.9;
        if (sw.alpha <= 0) this.shockwaves.splice(i, 1);
      }

      if (this.impactAlpha > 0) {
        this.impactAlpha = Math.max(0.25, this.impactAlpha - clampedDt * 0.55);
      }
    }

    stepManualDrive(dt, controls, simState, onCellChange, onCollision) {
      const clampedDt = Math.min(dt, 0.05);
      const sc = this.scenario;

      const forwardInput = (controls.up ? 1 : 0) - (controls.down ? 1 : 0);
      const turnInput = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);

      const turnTorque = turnInput * 10.5;
      this.rover.angularVel += turnTorque * clampedDt;
      this.rover.angularVel *= Math.pow(0.015, clampedDt);
      this.rover.angle += this.rover.angularVel * clampedDt;
      this.rover.targetAngle = this.rover.angle;

      const thrustMag = simState.energy > 0 ? (forwardInput * 11.5) / this.rover.mass : 0;
      const fx = Math.cos(this.rover.angle) * thrustMag;
      const fy = Math.sin(this.rover.angle) * thrustMag;

      this.rover.vx += fx * clampedDt;
      this.rover.vy += fy * clampedDt;
      this.rover.acceleration = Math.abs(thrustMag);

      const cosA = Math.cos(this.rover.angle);
      const sinA = Math.sin(this.rover.angle);
      const fwdVel = this.rover.vx * cosA + this.rover.vy * sinA;
      const latVel = -this.rover.vx * sinA + this.rover.vy * cosA;
      const dampedFwd = fwdVel * Math.pow(0.06, clampedDt);
      const dampedLat = latVel * Math.pow(0.0008, clampedDt);
      this.rover.vx = dampedFwd * cosA - dampedLat * sinA;
      this.rover.vy = dampedFwd * sinA + dampedLat * cosA;

      this.rover.x += this.rover.vx * clampedDt;
      this.rover.y += this.rover.vy * clampedDt;

      const r = this.rover.radius;
      const minX = 0.5 + r;
      const maxX = sc.cols + 0.5 - r;
      const minY = 0.5 + r;
      const maxY = sc.rows + 0.5 - r;
      let hitSomething = null;

      if (this.rover.x < minX) {
        this.rover.x = minX;
        this.rover.vx = Math.abs(this.rover.vx) * 0.45;
        hitSomething = { type: 'wall', targetRow: Math.round(this.rover.y), targetCol: 0 };
      } else if (this.rover.x > maxX) {
        this.rover.x = maxX;
        this.rover.vx = -Math.abs(this.rover.vx) * 0.45;
        hitSomething = { type: 'wall', targetRow: Math.round(this.rover.y), targetCol: sc.cols + 1 };
      }
      if (this.rover.y < minY) {
        this.rover.y = minY;
        this.rover.vy = Math.abs(this.rover.vy) * 0.45;
        hitSomething = { type: 'wall', targetRow: 0, targetCol: Math.round(this.rover.x) };
      } else if (this.rover.y > maxY) {
        this.rover.y = maxY;
        this.rover.vy = -Math.abs(this.rover.vy) * 0.45;
        hitSomething = { type: 'wall', targetRow: sc.rows + 1, targetCol: Math.round(this.rover.x) };
      }

      for (const [obsR, obsC] of sc.obstacles) {
        const boxMinX = obsC - 0.46;
        const boxMaxX = obsC + 0.46;
        const boxMinY = obsR - 0.46;
        const boxMaxY = obsR + 0.46;

        const closestX = Math.max(boxMinX, Math.min(this.rover.x, boxMaxX));
        const closestY = Math.max(boxMinY, Math.min(this.rover.y, boxMaxY));
        const dx = this.rover.x - closestX;
        const dy = this.rover.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < r * r) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = r - dist;
          this.rover.x += nx * overlap;
          this.rover.y += ny * overlap;

          const vn = this.rover.vx * nx + this.rover.vy * ny;
          if (vn < 0) {
            const restitution = 0.48;
            this.rover.vx -= (1 + restitution) * vn * nx;
            this.rover.vy -= (1 + restitution) * vn * ny;
          }
          hitSomething = { type: 'obstacle', targetRow: obsR, targetCol: obsC };
        }
      }

      if (hitSomething && this.manualCollisionCooldown <= 0) {
        this.manualCollisionCooldown = 0.45;
        this.impactCell = [hitSomething.targetRow, hitSomething.targetCol];
        this.impactAlpha = 1;
        this.spawnImpact(this.rover.x, this.rover.y, '#ef4444');
        if (onCollision) onCollision(hitSomething);
      }

      this.sonarCm = this.computeSonarCm();
      this.gyroDeg = Math.round((this.rover.angle * 180) / Math.PI);

      const curRow = Math.max(1, Math.min(sc.rows, Math.round(this.rover.y)));
      const curCol = Math.max(1, Math.min(sc.cols, Math.round(this.rover.x)));
      if ((curRow !== simState.row || curCol !== simState.col) && onCellChange) {
        onCellChange(curRow, curCol);
      }
    }

    animateStep(stepRecord, speedMultiplier, reducedMotion) {
      // Continuous SPIKE Prime differential-drive trajectory frames
      if (Array.isArray(stepRecord.frames) && stepRecord.frames.length > 0) {
        if (reducedMotion || speedMultiplier >= 99) {
          const last = stepRecord.frames[stepRecord.frames.length - 1];
          this._applyFrame(last);
          if (stepRecord.collision) {
            this.impactCell = [stepRecord.collision.targetRow, stepRecord.collision.targetCol];
            this.impactAlpha = 1;
          }
          this.visited.push([stepRecord.toPos[0], stepRecord.toPos[1]]);
          this.rover.vx = 0;
          this.rover.vy = 0;
          return Promise.resolve();
        }
        return this._playTrajectoryFrames(stepRecord, speedMultiplier || 1);
      }

      if (reducedMotion || speedMultiplier >= 99) {
        if (stepRecord.collision) {
          this.impactCell = [stepRecord.collision.targetRow, stepRecord.collision.targetCol];
          this.impactAlpha = 1;
        }
        this.moduleState = stepRecord.moduleAfter;
        this.rover.x = stepRecord.toPos[1];
        this.rover.y = stepRecord.toPos[0];
        this.rover.mass = stepRecord.moduleAfter === 'a bordo' ? 2.9 : 1.8;
        const targetDir = stepRecord.headingAfter || stepRecord.arg;
        if (targetDir && DIR_ANGLES[targetDir] !== undefined) {
          this.rover.angle = DIR_ANGLES[targetDir];
          this.rover.targetAngle = DIR_ANGLES[targetDir];
        }
        this.snapToState({
          row: stepRecord.toPos[0],
          col: stepRecord.toPos[1],
          heading: targetDir || 'este',
          moduleState: stepRecord.moduleAfter,
          clawState: stepRecord.clawAfter,
          visited: this.visited.concat([stepRecord.toPos])
        });
        return Promise.resolve();
      }

      const spd = speedMultiplier || 1;
      this.rover.mass = stepRecord.moduleAfter === 'a bordo' ? 2.9 : 1.8;

      if (stepRecord.fn === 'girar') {
        const targetHeading = stepRecord.headingAfter;
        this.rover.targetAngle = DIR_ANGLES[targetHeading] ?? this.rover.angle;
        return this._waitDuration(0.28 / spd);
      }

      if (stepRecord.fn === 'mover') {
        const targetHeading = stepRecord.arg || stepRecord.headingAfter;
        this.rover.targetAngle = DIR_ANGLES[targetHeading] ?? this.rover.angle;
        if (stepRecord.ok) return this._animateMove(stepRecord, spd);
        if (stepRecord.collision) return this._animateCollision(stepRecord, spd);
        return Promise.resolve();
      }

      if (stepRecord.fn === 'recoger') return this._animatePickUp(stepRecord, spd);
      if (stepRecord.fn === 'entregar') return this._animateDeliver(stepRecord, spd);

      if (stepRecord.fn === 'abrir_garra') {
        this.claw.targetExtension = 0.45;
        this.claw.targetJawOpen = 1.0;
        return this._waitDuration(0.32 / spd, () => { this.claw.targetExtension = 0.08; });
      }

      if (stepRecord.fn === 'cerrar_garra') {
        this.claw.targetExtension = 0.32;
        this.claw.targetJawOpen = 0.05;
        return this._waitDuration(0.32 / spd, () => { this.claw.targetExtension = 0.08; });
      }

      return Promise.resolve();
    }

    _applyFrame(f) {
      this.rover.x = f.x;
      this.rover.y = f.y;
      this.rover.angle = f.angle;
      this.rover.targetAngle = f.angle;
      this.rover.vx = f.vx || 0;
      this.rover.vy = f.vy || 0;
      this.rover.wheelPhase = f.wheelPhase ?? this.rover.wheelPhase;
      this.claw.jawOpen = f.jawOpen ?? this.claw.jawOpen;
      this.claw.targetJawOpen = this.claw.jawOpen;
      this.claw.extension = f.extension ?? this.claw.extension;
      this.claw.targetExtension = this.claw.extension;
      this.moduleState = f.moduleState || this.moduleState;
      this.modulePosVisual = { x: f.moduleX, y: f.moduleY };
      this.rover.mass = this.moduleState === 'a bordo' ? 2.9 : 1.8;
      this.sonarCm = f.sonarCm ?? this.computeSonarCm();
      this.gyroDeg = f.gyroDeg ?? 0;
      if (this.c5) {
        if (Array.isArray(f.comps)) {
          f.comps.forEach(([cx, cy, st], i) => {
            if (this.comps[i]) {
              this.comps[i].x = cx;
              this.comps[i].y = cy;
              this.comps[i].state = st;
            }
          });
        }
        if (f.distMm !== undefined) {
          this.sensors.distMm = f.distMm;
          this.sensors.color = f.color;
          this.sensors.forceDn = f.forceDn;
          this.sensors.t = f.t;
          this.sensors.rayLen = f.distMm >= 0 ? f.distMm / SENSOR_GEOMETRY.cellMm : null;
        }
        const last = this.trail[this.trail.length - 1];
        if (!last || Math.hypot(last[0] - f.x, last[1] - f.y) > 0.03) {
          this.trail.push([f.x, f.y]);
        }
      }
    }

    _interpFrames(f0, f1, alpha) {
      const interp = {
        x: f0.x + (f1.x - f0.x) * alpha,
        y: f0.y + (f1.y - f0.y) * alpha,
        angle: f0.angle + normalizeAngleDiff(f1.angle, f0.angle) * alpha,
        vx: f0.vx + (f1.vx - f0.vx) * alpha,
        vy: f0.vy + (f1.vy - f0.vy) * alpha,
        wheelPhase: f0.wheelPhase + (f1.wheelPhase - f0.wheelPhase) * alpha,
        jawOpen: f0.jawOpen + (f1.jawOpen - f0.jawOpen) * alpha,
        extension: f0.extension + (f1.extension - f0.extension) * alpha,
        moduleState: f1.moduleState,
        moduleX: f0.moduleX + (f1.moduleX - f0.moduleX) * alpha,
        moduleY: f0.moduleY + (f1.moduleY - f0.moduleY) * alpha,
        sonarCm: Math.round(f0.sonarCm + (f1.sonarCm - f0.sonarCm) * alpha),
        gyroDeg: Math.round(f0.gyroDeg + (f1.gyroDeg - f0.gyroDeg) * alpha)
      };
      if (f1.comps) {
        interp.comps = f1.comps.map((c1, k) => {
          const c0 = (f0.comps && f0.comps[k]) || c1;
          return [c0[0] + (c1[0] - c0[0]) * alpha, c0[1] + (c1[1] - c0[1]) * alpha, c1[2]];
        });
        const src = alpha < 0.5 ? f0 : f1;
        interp.distMm = src.distMm;
        interp.color = src.color;
        interp.forceDn = src.forceDn;
        interp.t = Math.round((f0.t ?? 0) + ((f1.t ?? 0) - (f0.t ?? 0)) * alpha);
      }
      return interp;
    }

    // ---------------------------------------------------------------- reproducción por tiempo simulado
    // Une los cuadros de todas las acciones en una sola línea de tiempo (ms simulados).
    // Permite que el editor siga cada línea de Python sincronizada con el robot.
    loadTimeline(steps) {
      const frames = [];
      (steps || []).forEach((s) => (s.frames || []).forEach((f) => {
        if (typeof f.t === 'number' && (!frames.length || f.t >= frames[frames.length - 1].t)) frames.push(f);
      }));
      this.timeline = frames.length ? frames : null;
      return Boolean(this.timeline);
    }

    // Recorre todos los cuadros (modo instantáneo) para que el rastro siga el camino real
    traceAllFrames() {
      (this.timeline || []).forEach((f) => this._applyFrame(f));
    }

    applyTime(tMs) {
      const fr = this.timeline;
      if (!fr) return;
      let lo = 0;
      let hi = fr.length - 1;
      if (tMs <= fr[0].t) {
        hi = 0;
      } else {
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (fr[mid].t <= tMs) lo = mid; else hi = mid - 1;
        }
      }
      const f0 = fr[hi];
      const f1 = fr[Math.min(hi + 1, fr.length - 1)];
      const span = f1.t - f0.t;
      // Huecos largos = robot quieto (sleep sin motores): se mantiene el último cuadro.
      const f = (span > 0 && span <= 60) ? this._interpFrames(f0, f1, (tMs - f0.t) / span) : { ...f0, vx: 0, vy: 0 };
      this._applyFrame(f);
      this.sensors.t = Math.round(tMs);
    }

    stepEffects(stepRecord) {
      if (stepRecord.collision) {
        this.impactCell = [stepRecord.collision.targetRow, stepRecord.collision.targetCol];
        this.impactAlpha = 1;
        this.spawnImpact(this.rover.x, this.rover.y, '#ef4444');
      } else if (stepRecord.moduleAfter === 'a bordo' && stepRecord.fn === 'spike_claw') {
        this.spawnImpact(this.rover.x, this.rover.y, '#fbbf24');
      } else if (stepRecord.moduleAfter === 'entregado') {
        this.spawnImpact(this.modulePosVisual.x, this.modulePosVisual.y, '#22c55e');
      }
    }

    _playTrajectoryFrames(stepRecord, spd) {
      return new Promise((resolve) => {
        const frames = stepRecord.frames;
        const totalDuration = Math.max(0.18, (frames.length / 30.0) / spd);
        let elapsed = 0;
        let lastVisited = this.visited[this.visited.length - 1] || [stepRecord.fromPos[0], stepRecord.fromPos[1]];

        this.activeAnim = {
          hasDirectAngle: true,
          hasDirectClaw: true,
          hasDirectWheel: true,
          update: (dt) => {
            elapsed += dt;
            const progress = Math.min(1, elapsed / totalDuration);
            const exactIdx = progress * (frames.length - 1);
            const i0 = Math.floor(exactIdx);
            const i1 = Math.min(frames.length - 1, i0 + 1);
            const alpha = exactIdx - i0;
            const f0 = frames[i0];
            const f1 = frames[i1];

            const interp = this._interpFrames(f0, f1, alpha);
            this._applyFrame(interp);

            if (this.abortRequested) {
              this.rover.vx = 0;
              this.rover.vy = 0;
              this.activeAnim = null;
              resolve();
              return;
            }
            const cr = Math.max(1, Math.min(this.scenario.rows, Math.round(interp.y)));
            const cc = Math.max(1, Math.min(this.scenario.cols, Math.round(interp.x)));
            if (cr !== lastVisited[0] || cc !== lastVisited[1]) {
              lastVisited = [cr, cc];
              this.visited.push(lastVisited);
            }

            if (progress >= 1) {
              this._applyFrame(frames[frames.length - 1]);
              this.rover.vx = 0;
              this.rover.vy = 0;
              if (stepRecord.collision) {
                this.impactCell = [stepRecord.collision.targetRow, stepRecord.collision.targetCol];
                this.impactAlpha = 1;
                this.spawnImpact(this.rover.x, this.rover.y, '#ef4444');
              } else if (stepRecord.moduleAfter === 'a bordo' && stepRecord.fn === 'spike_claw') {
                this.spawnImpact(this.rover.x, this.rover.y, '#fbbf24');
              } else if (stepRecord.moduleAfter === 'entregado') {
                this.spawnImpact(this.modulePosVisual.x, this.modulePosVisual.y, '#22c55e');
              }
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }

    _animateMove(stepRecord, spd) {
      return new Promise((resolve) => {
        const startX = stepRecord.fromPos[1];
        const startY = stepRecord.fromPos[0];
        const endX = stepRecord.toPos[1];
        const endY = stepRecord.toPos[0];
        const massFactor = this.rover.mass / 1.8;
        const duration = (0.36 * massFactor) / spd;
        let elapsed = 0;

        this.activeAnim = {
          update: (dt) => {
            elapsed += dt;
            const t = Math.min(1, elapsed / duration);
            const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            const prevX = this.rover.x;
            const prevY = this.rover.y;
            this.rover.x = startX + (endX - startX) * eased;
            this.rover.y = startY + (endY - startY) * eased;
            this.rover.vx = (this.rover.x - prevX) / Math.max(dt, 0.001);
            this.rover.vy = (this.rover.y - prevY) / Math.max(dt, 0.001);
            this.rover.acceleration = (1 - 2 * t) * (6 / (duration * duration));

            if (t >= 1) {
              this.rover.x = endX;
              this.rover.y = endY;
              this.rover.vx = 0;
              this.rover.vy = 0;
              this.rover.acceleration = 0;
              this.sonarCm = this.computeSonarCm();
              this.visited.push([stepRecord.toPos[0], stepRecord.toPos[1]]);
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }

    _animateCollision(stepRecord, spd) {
      return new Promise((resolve) => {
        const originX = stepRecord.fromPos[1];
        const originY = stepRecord.fromPos[0];
        const targetX = stepRecord.collision.targetCol;
        const targetY = stepRecord.collision.targetRow;
        const dx = targetX - originX;
        const dy = targetY - originY;
        const contactDist = 0.44;
        const impactX = originX + dx * contactDist;
        const impactY = originY + dy * contactDist;
        const isEnergy = stepRecord.collision.type === 'energy';

        const duration = 0.52 / spd;
        let elapsed = 0;
        let sparked = false;

        this.activeAnim = {
          update: (dt) => {
            elapsed += dt;
            const t = Math.min(1, elapsed / duration);

            if (isEnergy) {
              const shudder = Math.sin(t * Math.PI * 4) * 0.05 * (1 - t);
              this.rover.x = originX + dx * shudder;
              this.rover.y = originY + dy * shudder;
              if (!sparked) {
                sparked = true;
                this.impactCell = [stepRecord.fromPos[0], stepRecord.fromPos[1]];
                this.impactAlpha = 1;
                this.spawnImpact(originX, originY, '#ef4444');
              }
            } else if (t < 0.42) {
              const p = t / 0.42;
              const easeIn = p * p;
              this.rover.x = originX + (impactX - originX) * easeIn;
              this.rover.y = originY + (impactY - originY) * easeIn;
              this.rover.vx = dx * 3.5;
              this.rover.vy = dy * 3.5;
            } else {
              if (!sparked) {
                sparked = true;
                this.impactCell = [targetY, targetX];
                this.impactAlpha = 1;
                this.spawnImpact(originX + dx * 0.5, originY + dy * 0.5, '#ef4444');
              }
              const p = (t - 0.42) / 0.58;
              const damp = Math.pow(1 - p, 2);
              const bounce = Math.cos(p * Math.PI * 1.5);
              this.rover.x = originX + (impactX - originX) * damp * Math.max(0, bounce);
              this.rover.y = originY + (impactY - originY) * damp * Math.max(0, bounce);
              this.rover.vx = -dx * damp * 2;
              this.rover.vy = -dy * damp * 2;
            }

            if (t >= 1) {
              this.rover.x = originX;
              this.rover.y = originY;
              this.rover.vx = 0;
              this.rover.vy = 0;
              this.rover.acceleration = 0;
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }

    _animatePickUp(stepRecord, spd) {
      return new Promise((resolve) => {
        const total = 0.6 / spd;
        let elapsed = 0;
        let clamped = false;

        this.claw.targetExtension = 0.92;
        this.claw.targetJawOpen = 1.0;

        this.activeAnim = {
          update: (dt) => {
            elapsed += dt;
            const t = Math.min(1, elapsed / total);
            if (t > 0.38 && !clamped) {
              clamped = true;
              if (stepRecord.ok) {
                this.claw.targetJawOpen = 0.28;
                this.moduleState = 'a bordo';
                this.rover.mass = 2.9;
                this.spawnImpact(this.rover.x, this.rover.y, '#fbbf24');
              } else {
                this.claw.targetJawOpen = 0.05;
                this.spawnImpact(this.rover.x, this.rover.y, '#ef4444');
              }
            }
            if (t > 0.68) {
              this.claw.targetExtension = stepRecord.ok ? 0.4 : 0.08;
              if (!stepRecord.ok) this.claw.targetJawOpen = 0.9;
            }
            if (t >= 1) {
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }

    _animateDeliver(stepRecord, spd) {
      return new Promise((resolve) => {
        const total = 0.6 / spd;
        let elapsed = 0;
        let released = false;

        if (stepRecord.ok) this.claw.targetExtension = 0.78;
        else {
          this.claw.targetExtension = 0.65;
          this.claw.targetJawOpen = 0.9;
        }

        this.activeAnim = {
          update: (dt) => {
            elapsed += dt;
            const t = Math.min(1, elapsed / total);
            if (t > 0.42 && !released) {
              released = true;
              if (stepRecord.ok) {
                this.claw.targetJawOpen = 1.0;
                this.moduleState = 'entregado';
                this.modulePosVisual = { x: this.scenario.deliveryPos[1], y: this.scenario.deliveryPos[0] };
                this.rover.mass = 1.8;
                this.spawnImpact(this.modulePosVisual.x, this.modulePosVisual.y, '#22c55e');
              } else {
                this.claw.targetJawOpen = 0.05;
                this.spawnImpact(this.rover.x, this.rover.y, '#ef4444');
              }
            }
            if (t > 0.72) {
              this.claw.targetExtension = 0.08;
              this.claw.targetJawOpen = 0.9;
            }
            if (t >= 1) {
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }

    _waitDuration(duration, onComplete) {
      return new Promise((resolve) => {
        let elapsed = 0;
        this.activeAnim = {
          update: (dt) => {
            elapsed += dt;
            if (elapsed >= duration) {
              if (onComplete) onComplete();
              this.activeAnim = null;
              resolve();
            }
          }
        };
      });
    }
  }

  const api = { PhysicsWorld, SENSOR_GEOMETRY, computeSensorsC5 };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.Physics = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
