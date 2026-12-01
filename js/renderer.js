(function (root) {
  'use strict';

  // Aerospace JPL / Industrial Hardware Palette (warm charcoal & international orange)
  const PALETTE = {
    frameBg: '#0b0c0f',
    deckBase: '#14161c',
    deckAlt: '#171a21',
    gridLine: '#232732',
    gridMajor: '#383e4d',
    axisText: '#9ca3af',
    cellText: '#3f4554',
    trail: 'rgba(255, 90, 31, 0.34)',
    roverChassis: '#232731',
    roverTrim: '#ff5a1f',
    roverSteel: '#d1d5db',
    clawArm: '#e5e7eb',
    clawJoint: '#ff5a1f',
    moduleGold: '#fbbf24',
    moduleCore: '#fef08a',
    moduleGlow: 'rgba(251, 191, 36, 0.24)',
    deliveryGreen: '#22c55e',
    obstacleBody: '#1e212a',
    obstacleRim: '#6b7280',
    obstacleStripe: '#3a3f4b',
    danger: '#ef4444'
  };

  // Paleta de la mesa del Challenge #5 (tapete claro tipo WRO)
  const C5 = {
    mat: '#ecebe4',
    grid: '#cfcbbd',
    gridMinor: '#e0ddd2',
    wall: '#3b4150',
    marks: {
      blue: '#1d6fd8',
      yellow: '#f5c400',
      red: '#d7262e',
      green: '#1f9d4c',
      white: '#f4f2ea',
      black: '#1a1a1a',
      orange: '#f08a00',
      azure: '#38bdf8',
      violet: '#7c3aed',
      magenta: '#db2777',
      turquoise: '#14b8a6'
    }
  };

  class ArenaRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.hoverCell = null;
      this.layout = {
        padLeft: 36,
        padTop: 34,
        padRight: 16,
        padBottom: 16,
        cellSize: 64
      };
    }

    // Forma del tablero (filas x columnas): el lienzo del Challenge #5 es rectangular.
    setBoardShape(rows, cols) {
      if (this.boardRows === rows && this.boardCols === cols) return;
      this.boardRows = rows;
      this.boardCols = cols;
      this.resize();
    }

    resize() {
      const parent = this.canvas.parentElement;
      const dpr = root.devicePixelRatio || 1;
      const isGameMode = typeof document !== 'undefined' && document.body.classList.contains('is-game-mode');
      const rows = this.boardRows || 1;
      const cols = this.boardCols || 1;
      const availW = parent.clientWidth - 16 || 480;
      const availH = parent.clientHeight - 16 || 480;
      let w;
      let h;
      if (cols !== rows) {
        const padX = this.layout.padLeft + this.layout.padRight;
        const padY = this.layout.padTop + this.layout.padBottom;
        const capW = isGameMode ? 1500 : 900;
        const cell = Math.max(34, Math.min((Math.min(availW, capW) - padX) / cols, (availH - padY) / rows));
        w = Math.round(cell * cols + padX);
        h = Math.round(cell * rows + padY);
      } else {
        const cap = isGameMode ? 960 : 560;
        const size = Math.max(280, Math.min(availW, availH, cap));
        w = size;
        h = size;
      }
      this.canvas.style.width = `${w}px`;
      this.canvas.style.height = `${h}px`;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.logicalSize = Math.max(w, h);
      this.logicalW = w;
      this.logicalH = h;
    }

    // Posición del puntero en coordenadas de tablero continuas [fila, columna] (centro de celda = entero).
    getPointFromPointer(clientX, clientY, scenario) {
      const rect = this.canvas.getBoundingClientRect();
      const { padLeft, padTop, cellSize } = this.layout;
      const col = (clientX - rect.left - padLeft) / cellSize + 0.5;
      const row = (clientY - rect.top - padTop) / cellSize + 0.5;
      if (row < 0.5 || row > scenario.rows + 0.5 || col < 0.5 || col > scenario.cols + 0.5) return null;
      return [row, col];
    }

    getCellFromPointer(clientX, clientY, scenario) {
      const rect = this.canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      const { padLeft, padTop, cellSize } = this.layout;
      const col = Math.floor((x - padLeft) / cellSize) + 1;
      const row = Math.floor((y - padTop) / cellSize) + 1;
      if (row >= 1 && row <= scenario.rows && col >= 1 && col <= scenario.cols) {
        return [row, col];
      }
      return null;
    }

    _cellCenter(row, col) {
      const { padLeft, padTop, cellSize } = this.layout;
      return {
        cx: padLeft + (col - 0.5) * cellSize,
        cy: padTop + (row - 0.5) * cellSize
      };
    }

    render(physics, scenario, simState, timeSec, isEditing) {
      if (!this.logicalSize) this.resize();
      if (scenario.challenge5) {
        this._renderC5(physics, scenario, simState, timeSec);
        return;
      }
      const ctx = this.ctx;
      const size = this.logicalSize;
      const rows = scenario.rows;
      const cols = scenario.cols;

      const availW = (this.logicalW || size) - this.layout.padLeft - this.layout.padRight;
      const availH = (this.logicalH || size) - this.layout.padTop - this.layout.padBottom;
      const cellSize = Math.floor(Math.min(availW / cols, availH / rows));
      this.layout.cellSize = cellSize;

      const boardW = cellSize * cols;
      const boardH = cellSize * rows;
      const ox = this.layout.padLeft;
      const oy = this.layout.padTop;

      // Clear background
      ctx.fillStyle = PALETTE.frameBg;
      ctx.fillRect(0, 0, size, size);

      // Axis ruler labels (1-indexed)
      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = PALETTE.axisText;

      for (let c = 1; c <= cols; c += 1) {
        ctx.fillText(String(c), ox + (c - 0.5) * cellSize, oy - 16);
      }
      for (let r = 1; r <= rows; r += 1) {
        ctx.fillText(String(r), ox - 18, oy + (r - 0.5) * cellSize);
      }

      // Metallic station deck tiles (subtle alternating plating + corner rivets)
      for (let r = 1; r <= rows; r += 1) {
        for (let c = 1; c <= cols; c += 1) {
          const x = ox + (c - 1) * cellSize;
          const y = oy + (r - 1) * cellSize;
          ctx.fillStyle = (r + c) % 2 === 0 ? PALETTE.deckBase : PALETTE.deckAlt;
          ctx.fillRect(x, y, cellSize, cellSize);

          ctx.strokeStyle = PALETTE.gridLine;
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, cellSize, cellSize);

          // Tiny corner rivets for physical deck feel
          ctx.fillStyle = '#262b36';
          ctx.fillRect(x + 3, y + 3, 2, 2);
          ctx.fillRect(x + cellSize - 5, y + cellSize - 5, 2, 2);

          ctx.fillStyle = PALETTE.cellText;
          ctx.font = '500 9.5px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(`${r},${c}`, x + 6, y + 5);
        }
      }

      // Outer calibrated frame
      ctx.strokeStyle = PALETTE.gridMajor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ox, oy, boardW, boardH);

      // Visited tire track / telemetry trail
      if (physics.visited.length > 1) {
        ctx.save();
        ctx.strokeStyle = PALETTE.trail;
        ctx.lineWidth = Math.max(2.5, cellSize * 0.06);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        physics.visited.forEach(([r, c], idx) => {
          const pt = this._cellCenter(r, c);
          if (idx === 0) ctx.moveTo(pt.cx, pt.cy);
          else ctx.lineTo(pt.cx, pt.cy);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Start bay
      this._drawStartPad(scenario.start[0], scenario.start[1], cellSize);

      // Delivery docking bay
      this._drawDeliveryPad(
        scenario.deliveryPos[0],
        scenario.deliveryPos[1],
        cellSize,
        physics.moduleState === 'entregado',
        timeSec
      );

      // Bulkhead obstacles
      scenario.obstacles.forEach(([r, c]) => {
        this._drawObstacle(r, c, cellSize);
      });

      // Collision highlight on blocked cell or perimeter wall
      if (physics.impactCell && physics.impactAlpha > 0) {
        const [ir, ic] = physics.impactCell;
        if (ir >= 1 && ir <= rows && ic >= 1 && ic <= cols) {
          const x = ox + (ic - 1) * cellSize;
          const y = oy + (ir - 1) * cellSize;
          ctx.save();
          ctx.strokeStyle = PALETTE.danger;
          ctx.fillStyle = `rgba(239, 68, 68, ${0.22 * physics.impactAlpha})`;
          ctx.lineWidth = 2.5;
          ctx.fillRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.strokeRect(x + 2, y + 2, cellSize - 4, cellSize - 4);
          ctx.restore();
        } else {
          const clampedR = Math.max(1, Math.min(rows, ir));
          const clampedC = Math.max(1, Math.min(cols, ic));
          const x = ox + (clampedC - 1) * cellSize;
          const y = oy + (clampedR - 1) * cellSize;
          ctx.save();
          ctx.strokeStyle = PALETTE.danger;
          ctx.lineWidth = 4;
          ctx.beginPath();
          if (ir < 1) { ctx.moveTo(x, oy); ctx.lineTo(x + cellSize, oy); }
          if (ir > rows) { ctx.moveTo(x, oy + boardH); ctx.lineTo(x + cellSize, oy + boardH); }
          if (ic < 1) { ctx.moveTo(ox, y); ctx.lineTo(ox, y + cellSize); }
          if (ic > cols) { ctx.moveTo(ox + boardW, y); ctx.lineTo(ox + boardW, y + cellSize); }
          ctx.stroke();
          ctx.restore();
        }
      }

      // Module when available or delivered
      if (physics.moduleState !== 'a bordo') {
        this._drawModule(
          physics.modulePosVisual.y,
          physics.modulePosVisual.x,
          cellSize,
          physics.moduleState === 'entregado',
          timeSec
        );
      }

      // Rover + articulated 2-link claw
      this._drawRover(physics, simState, cellSize);

      // Module clamped inside claw when carried
      if (physics.moduleState === 'a bordo') {
        this._drawModule(
          physics.modulePosVisual.y,
          physics.modulePosVisual.x,
          cellSize * 0.76,
          false,
          timeSec
        );
      }

      // Shockwaves & spark particles
      physics.shockwaves.forEach((sw) => {
        const pt = this._cellCenter(sw.y, sw.x);
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.cx, pt.cy, sw.radius * cellSize * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      physics.particles.forEach((p) => {
        const pt = this._cellCenter(p.y, p.x);
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.beginPath();
        ctx.arc(pt.cx, pt.cy, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Map editor hover outline
      if (isEditing && this.hoverCell) {
        const [hr, hc] = this.hoverCell;
        const x = ox + (hc - 1) * cellSize;
        const y = oy + (hr - 1) * cellSize;
        ctx.save();
        ctx.strokeStyle = PALETTE.roverTrim;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(x + 3, y + 3, cellSize - 6, cellSize - 6);
        ctx.restore();
      }
    }

    // ===================================================================
    // Challenge #5 · Mesa del cohete con robot SPIKE Prime en vista superior
    // ===================================================================
    _renderC5(physics, scenario, simState, timeSec) {
      const ctx = this.ctx;
      const W = this.logicalW || this.logicalSize;
      const H = this.logicalH || this.logicalSize;
      const { rows, cols } = scenario;
      const { padLeft, padTop, padRight, padBottom } = this.layout;
      const cs = Math.floor(Math.min((W - padLeft - padRight) / cols, (H - padTop - padBottom) / rows));
      this.layout.cellSize = cs;
      const ox = padLeft;
      const oy = padTop;
      const bw = cs * cols;
      const bh = cs * rows;
      const P = (row, col) => this._cellCenter(row, col);

      ctx.fillStyle = PALETTE.frameBg;
      ctx.fillRect(0, 0, W, H);

      // Regla en milímetros (cada línea = 200 mm)
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = PALETTE.axisText;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (let c = 0; c <= cols; c += 1) ctx.fillText(String(c * 200), ox + c * cs, oy - 14);
      ctx.textAlign = 'right';
      for (let r = 0; r <= rows; r += 1) ctx.fillText(String(r * 200), ox - 6, oy + r * cs);

      // Tapete claro con cuadrícula de 200 mm y marcas finas cada 100 mm
      ctx.fillStyle = C5.mat;
      ctx.fillRect(ox, oy, bw, bh);
      ctx.strokeStyle = C5.gridMinor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0.5; c < cols; c += 1) { ctx.moveTo(ox + c * cs, oy); ctx.lineTo(ox + c * cs, oy + bh); }
      for (let r = 0.5; r < rows; r += 1) { ctx.moveTo(ox, oy + r * cs); ctx.lineTo(ox + bw, oy + r * cs); }
      ctx.stroke();
      ctx.strokeStyle = C5.grid;
      ctx.beginPath();
      for (let c = 1; c < cols; c += 1) { ctx.moveTo(ox + c * cs, oy); ctx.lineTo(ox + c * cs, oy + bh); }
      for (let r = 1; r < rows; r += 1) { ctx.moveTo(ox, oy + r * cs); ctx.lineTo(ox + bw, oy + r * cs); }
      ctx.stroke();

      // Marcas de color (zona de salida, almacenes y plataforma)
      (scenario.marks || []).forEach((m) => {
        const { cx, cy } = P(m.row, m.col);
        const w = (m.w ?? 1) * cs;
        const h = (m.h ?? 1) * cs;
        ctx.fillStyle = C5.marks[m.color] || '#888';
        ctx.globalAlpha = 0.92;
        ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
        ctx.globalAlpha = 1;
        if (m.label) {
          ctx.fillStyle = m.color === 'yellow' || m.color === 'white' ? '#1f2937' : '#ffffff';
          ctx.font = `700 ${Math.max(8, Math.round(cs * 0.11))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(m.label, cx, cy + h / 2 - 3);
        }
      });

      // Plataforma de lanzamiento (anillos sobre la marca verde)
      if (scenario.pad) {
        const { cx, cy } = P(scenario.pad.row, scenario.pad.col);
        const done = physics.comps.filter((c) => c.state === 'integrada' || c.state === 'colocada').length;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, cs * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(cx - cs * 0.42, cy); ctx.lineTo(cx - cs * 0.2, cy);
        ctx.moveTo(cx + cs * 0.2, cy); ctx.lineTo(cx + cs * 0.42, cy);
        ctx.moveTo(cx, cy - cs * 0.42); ctx.lineTo(cx, cy - cs * 0.2);
        ctx.moveTo(cx, cy + cs * 0.2); ctx.lineTo(cx, cy + cs * 0.42);
        ctx.stroke();
        if (done > 0) {
          ctx.strokeStyle = `rgba(187, 247, 208, ${0.55 + 0.35 * Math.sin(timeSec * 4)})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, cs * 0.36, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Borde de la mesa (sólido)
      ctx.strokeStyle = C5.wall;
      ctx.lineWidth = 4;
      ctx.strokeRect(ox - 2, oy - 2, bw + 4, bh + 4);

      // Rastro continuo del robot
      if (physics.trail.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 90, 31, 0.55)';
        ctx.lineWidth = Math.max(2, cs * 0.025);
        ctx.setLineDash([6, 5]);
        ctx.lineJoin = 'round';
        ctx.beginPath();
        physics.trail.forEach(([x, y], i) => {
          const { cx, cy } = P(y, x);
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Obstáculos (editables con el mouse)
      const half = scenario.obstacleHalf ?? 0.46;
      const ed = this.editor || {};
      scenario.obstacles.forEach(([r, c], idx) => {
        this._drawObstacleC5(r, c, half, cs, idx === ed.hoverIdx, idx === ed.dragIdx);
      });
      if (ed.ghost) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        this._drawObstacleC5(ed.ghost[0], ed.ghost[1], half, cs, true, false);
        ctx.restore();
      }

      // Contacto reciente con obstáculo o borde
      if (physics.impactCell && physics.impactAlpha > 0) {
        const [ir, ic] = physics.impactCell;
        ctx.save();
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 3;
        ctx.globalAlpha = Math.min(1, physics.impactAlpha);
        if (ir >= 0.5 && ir <= rows + 0.5 && ic >= 0.5 && ic <= cols + 0.5) {
          const { cx, cy } = P(ir, ic);
          ctx.strokeRect(cx - half * cs - 3, cy - half * cs - 3, half * 2 * cs + 6, half * 2 * cs + 6);
        } else {
          ctx.strokeRect(ox - 4, oy - 4, bw + 8, bh + 8);
        }
        ctx.restore();
      }

      // Haz del sensor ultrasónico (puerto D)
      this._drawSonarBeam(physics, cs);

      // Piezas del cohete que no van en la garra
      physics.comps.forEach((comp) => {
        if (comp.state !== 'a bordo' && comp.state !== 'colocada') this._drawComponent(comp, cs, timeSec);
      });
      physics.comps.forEach((comp) => {
        if (comp.state === 'colocada') this._drawComponent(comp, cs, timeSec);
      });

      // Robot SPIKE Prime
      this._drawSpikeRobot(physics, simState, cs);

      // Pieza sujeta por la garra (encima del robot)
      physics.comps.forEach((comp) => {
        if (comp.state === 'a bordo') this._drawComponent(comp, cs, timeSec);
      });

      // Efectos de impacto
      this._drawEffects(physics, cs);

      // Coordenadas del obstáculo bajo el puntero (editor)
      if (ed.tooltip) {
        const { text, row, col } = ed.tooltip;
        const { cx, cy } = P(row, col);
        ctx.font = '600 11px "JetBrains Mono", monospace';
        const tw = ctx.measureText(text).width + 12;
        const tx = Math.min(Math.max(cx - tw / 2, 2), W - tw - 2);
        const ty = Math.max(cy - half * cs - 26, 2);
        ctx.fillStyle = 'rgba(11,12,15,0.9)';
        ctx.fillRect(tx, ty, tw, 20);
        ctx.fillStyle = '#f3f4f6';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, tx + 6, ty + 10);
      }
    }

    _drawObstacleC5(row, col, half, cs, hover, dragging) {
      const ctx = this.ctx;
      const { cx, cy } = this._cellCenter(row, col);
      const s = half * cs;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(cx - s + 3, cy - s + 4, s * 2, s * 2);
      ctx.fillStyle = dragging ? '#4b5563' : '#2f343f';
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);
      ctx.beginPath();
      ctx.rect(cx - s, cy - s, s * 2, s * 2);
      ctx.clip();
      ctx.strokeStyle = '#f5c400';
      ctx.lineWidth = Math.max(2, cs * 0.035);
      ctx.globalAlpha = 0.55;
      for (let d = -s * 2; d <= s * 2; d += cs * 0.16) {
        ctx.beginPath();
        ctx.moveTo(cx + d - s, cy + s);
        ctx.lineTo(cx + d + s, cy - s);
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = hover ? PALETTE.roverTrim : '#111827';
      ctx.lineWidth = hover ? 2.5 : 1.5;
      ctx.strokeRect(cx - s, cy - s, s * 2, s * 2);
      ctx.restore();
    }

    _drawSonarBeam(physics, cs) {
      const ctx = this.ctx;
      const r = physics.rover;
      const off = 0.36;
      const ca = Math.cos(r.angle);
      const sa = Math.sin(r.angle);
      const start = this._cellCenter(r.y + sa * off, r.x + ca * off);
      const valid = physics.sensors.distMm >= 0 && physics.sensors.rayLen !== null;
      const len = valid ? physics.sensors.rayLen : 10; // 2000 mm de alcance
      const end = this._cellCenter(r.y + sa * (off + len), r.x + ca * (off + len));
      ctx.save();
      const { padLeft, padTop } = this.layout;
      ctx.beginPath();
      ctx.rect(padLeft, padTop, cs * this.boardCols, cs * this.boardRows);
      ctx.clip();
      const grad = ctx.createLinearGradient(start.cx, start.cy, end.cx, end.cy);
      grad.addColorStop(0, valid ? 'rgba(14,165,233,0.9)' : 'rgba(14,165,233,0.45)');
      grad.addColorStop(1, valid ? 'rgba(14,165,233,0.9)' : 'rgba(14,165,233,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      if (!valid) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(start.cx, start.cy);
      ctx.lineTo(end.cx, end.cy);
      ctx.stroke();
      if (valid) {
        ctx.fillStyle = '#0ea5e9';
        ctx.beginPath();
        ctx.arc(end.cx, end.cy, 4, 0, Math.PI * 2);
        ctx.fill();
        // Etiqueta de la lectura con fondo propio, encima del haz
        const label = `D ${physics.sensors.distMm} mm`;
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(label).width + 10;
        const mx = (start.cx + end.cx) / 2 - tw / 2;
        const my = (start.cy + end.cy) / 2 - 22;
        ctx.fillStyle = 'rgba(8, 47, 73, 0.92)';
        ctx.fillRect(mx, my, tw, 16);
        ctx.fillStyle = '#e0f2fe';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx + 5, my + 8.5);
      }
      ctx.restore();
    }

    _drawComponent(comp, cs, timeSec) {
      const ctx = this.ctx;
      const { cx, cy } = this._cellCenter(comp.y, comp.x);
      const isNose = comp.id === 'punta';
      const r = cs * (comp.state === 'colocada' ? 0.11 : isNose ? 0.13 : 0.15);
      ctx.save();
      if (comp.state === 'disponible' || comp.state === 'suelta') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.arc(cx + 2, cy + 3, r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (isNose) {
        const g = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.25, r * 0.1, cx, cy, r);
        g.addColorStop(0, '#fff1f2');
        g.addColorStop(0.55, '#f87171');
        g.addColorStop(1, '#b91c1c');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#7f1d1d';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#450a0a';
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, r * 0.16), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.strokeStyle = '#2563eb';
        ctx.lineWidth = Math.max(2, r * 0.22);
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
      if (comp.state === 'suelta') {
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      // La marca de color ya rotula la pieza en su lugar; solo se rotula si quedó suelta en otro sitio
      if (comp.state === 'suelta') {
        ctx.setLineDash([]);
        ctx.font = `700 ${Math.max(8, Math.round(cs * 0.1))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = '#111827';
        ctx.fillText(isNose ? 'PUNTA' : 'SECCIÓN', cx, cy + r + 3);
      }
      ctx.restore();
    }

    _drawSpikeRobot(physics, simState, cs) {
      const ctx = this.ctx;
      const rv = physics.rover;
      const { cx, cy } = this._cellCenter(rv.y, rv.x);
      const u = cs; // 1 unidad = 1 celda = 200 mm
      const err = simState.missionStatus === 'error';
      const rr = (x, y, w, h, rad) => {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x * u, y * u, w * u, h * u, rad * u);
        else ctx.rect(x * u, y * u, w * u, h * u);
      };
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rv.angle);

      // Sombra
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      rr(-0.3 + 0.015, -0.37 + 0.02, 0.62, 0.74, 0.06);
      ctx.fill();

      // Ruedas (56 mm) con banda que gira
      [-1, 1].forEach((side) => {
        ctx.fillStyle = '#1f2125';
        rr(-0.14, side > 0 ? 0.29 : -0.37, 0.28, 0.08, 0.025);
        ctx.fill();
        ctx.strokeStyle = '#4b5058';
        ctx.lineWidth = 1;
        const phase = ((Math.abs(rv.wheelPhase) * 0.6) % 1) * 0.07;
        for (let k = -0.14 + phase; k < 0.14; k += 0.07) {
          ctx.beginPath();
          ctx.moveTo(k * u, (side > 0 ? 0.29 : -0.37) * u);
          ctx.lineTo(k * u, (side > 0 ? 0.37 : -0.29) * u);
          ctx.stroke();
        }
      });

      // Motores grandes A (izquierda) y B (derecha)
      [-1, 1].forEach((side) => {
        ctx.fillStyle = '#f4f4f2';
        rr(-0.2, side > 0 ? 0.12 : -0.29, 0.36, 0.17, 0.05);
        ctx.fill();
        ctx.strokeStyle = '#9aa0a8';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#5f6670';
        ctx.beginPath();
        ctx.arc(0, side * 0.205 * u, 0.045 * u, 0, Math.PI * 2);
        ctx.fill();
      });

      // Garra (motor C): brazos y mordazas
      const jawY = 0.12 + physics.claw.jawOpen * 0.08;
      const reach = 0.55 + (physics.claw.extension - 0.38) * 0.05;
      ctx.strokeStyle = '#2b2f36';
      ctx.lineWidth = Math.max(3, 0.035 * u);
      ctx.lineCap = 'round';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(0.2 * u, side * 0.14 * u);
        ctx.lineTo(0.42 * u, side * jawY * u);
        ctx.lineTo((reach + 0.1) * u, side * jawY * u);
        ctx.lineTo((reach + 0.14) * u, side * (jawY - 0.05) * u);
        ctx.stroke();
      });
      ctx.fillStyle = '#f4f4f2';
      rr(0.14, -0.13, 0.12, 0.26, 0.03);
      ctx.fill();
      ctx.strokeStyle = '#9aa0a8';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Hub SPIKE Prime: cuerpo blanco con marco amarillo, matriz 5x5 y botón central
      ctx.fillStyle = '#ffd500';
      rr(-0.27, -0.16, 0.42, 0.32, 0.05);
      ctx.fill();
      ctx.fillStyle = '#fbfbfa';
      rr(-0.25, -0.14, 0.38, 0.28, 0.04);
      ctx.fill();
      ctx.strokeStyle = err ? PALETTE.danger : '#c9c3a8';
      ctx.lineWidth = err ? 2.5 : 1;
      ctx.stroke();
      const lit = new Set([2, 6, 8, 10, 12, 14, 17, 22]); // flecha hacia adelante
      for (let i = 0; i < 5; i += 1) {
        for (let j = 0; j < 5; j += 1) {
          const idx = j * 5 + (4 - i);
          ctx.fillStyle = lit.has(idx) ? '#ffe680' : '#d8d6cc';
          const px = (-0.02 + i * 0.03) * u;
          const py = (-0.06 + j * 0.03) * u;
          ctx.fillRect(px - 0.009 * u, py - 0.009 * u, 0.018 * u, 0.018 * u);
        }
      }
      ctx.fillStyle = '#c7c9cc';
      ctx.beginPath();
      ctx.arc(-0.15 * u, 0, 0.035 * u, 0, Math.PI * 2);
      ctx.fill();

      // Puertos del hub: A C E a la izquierda, B D F a la derecha
      const ports = [['A', -1, -0.18], ['C', -1, -0.06], ['E', -1, 0.06], ['B', 1, -0.18], ['D', 1, -0.06], ['F', 1, 0.06]];
      ports.forEach(([name, side, px]) => {
        ctx.fillStyle = '#2b2f36';
        ctx.fillRect((px - 0.025) * u, side > 0 ? 0.125 * u : -0.145 * u, 0.05 * u, 0.02 * u);
        if (u >= 64) {
          ctx.fillStyle = '#6b6550';
          ctx.font = `700 ${Math.round(u * 0.055)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, px * u, side * 0.1 * u);
        }
      });

      // Sensor ultrasónico (D): dos "ojos"
      ctx.fillStyle = '#2b2f36';
      rr(0.3, -0.11, 0.08, 0.22, 0.03);
      ctx.fill();
      [-1, 1].forEach((side) => {
        ctx.fillStyle = physics.sensors.distMm >= 0 ? '#38bdf8' : '#e5e7eb';
        ctx.beginPath();
        ctx.arc(0.345 * u, side * 0.062 * u, 0.034 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(0.345 * u, side * 0.062 * u, 0.016 * u, 0, Math.PI * 2);
        ctx.fill();
      });

      // Sensor de fuerza (F): émbolo frontal, rojo cuando está presionado
      const pressed = physics.sensors.forceDn > 0;
      ctx.fillStyle = '#3f444c';
      rr(0.37, -0.025, 0.035, 0.05, 0.008);
      ctx.fill();
      ctx.fillStyle = pressed ? '#ef4444' : '#9ca3af';
      rr(0.4, -0.022, 0.02, 0.044, 0.006);
      ctx.fill();

      // Sensor de color (E): mira al piso, el anillo toma el color detectado
      ctx.fillStyle = '#2b2f36';
      ctx.beginPath();
      ctx.arc(0.3 * u, 0, 0.032 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C5.marks[physics.sensors.color] || '#f4f2ea';
      ctx.beginPath();
      ctx.arc(0.3 * u, 0, 0.02 * u, 0, Math.PI * 2);
      ctx.fill();

      // Etiquetas de sensores
      if (u >= 56) {
        ctx.font = `800 ${Math.round(u * 0.06)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0369a1';
        ctx.fillText('D', 0.34 * u, -0.155 * u);
        ctx.fillStyle = '#b91c1c';
        ctx.fillText('F', 0.47 * u, 0);
        ctx.fillStyle = '#374151';
        ctx.fillText('E', 0.255 * u, 0.0);
        ctx.fillText('C', 0.2 * u, 0.175 * u);
      }
      ctx.restore();
    }

    _drawEffects(physics) {
      const ctx = this.ctx;
      const cs = this.layout.cellSize;
      physics.shockwaves.forEach((sw) => {
        const pt = this._cellCenter(sw.y, sw.x);
        ctx.save();
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = Math.max(0, sw.alpha);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pt.cx, pt.cy, sw.radius * cs * 0.55, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
      physics.particles.forEach((p) => {
        const pt = this._cellCenter(p.y, p.x);
        ctx.save();
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.beginPath();
        ctx.arc(pt.cx, pt.cy, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    _drawStartPad(row, col, cellSize) {
      const { cx, cy } = this._cellCenter(row, col);
      const r = cellSize * 0.34;
      const ctx = this.ctx;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(cx - r, cy - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(255, 90, 31, 0.55)';
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('BASE', cx, cy + r - 10);
      ctx.restore();
    }

    _drawDeliveryPad(row, col, cellSize, docked, timeSec) {
      const { cx, cy } = this._cellCenter(row, col);
      const s = cellSize * 0.38;
      const b = cellSize * 0.14;
      const ctx = this.ctx;
      const pulse = docked ? 1 : 0.72 + 0.28 * Math.sin(timeSec * 3.5);

      ctx.save();
      ctx.fillStyle = docked ? 'rgba(34, 197, 94, 0.2)' : 'rgba(34, 197, 94, 0.07)';
      ctx.fillRect(cx - s, cy - s, s * 2, s * 2);

      // Corner alignment brackets
      ctx.strokeStyle = PALETTE.deliveryGreen;
      ctx.globalAlpha = pulse;
      ctx.lineWidth = 2.4;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.moveTo(cx + sx * s, cy + sy * (s - b));
        ctx.lineTo(cx + sx * s, cy + sy * s);
        ctx.lineTo(cx + sx * (s - b), cy + sy * s);
        ctx.stroke();
      });

      // Docking ring
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, s * 0.38, 0, Math.PI * 2);
      ctx.moveTo(cx - s * 0.55, cy);
      ctx.lineTo(cx + s * 0.55, cy);
      ctx.moveTo(cx, cy - s * 0.55);
      ctx.lineTo(cx, cy + s * 0.55);
      ctx.stroke();

      ctx.fillStyle = PALETTE.deliveryGreen;
      ctx.font = '700 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('ENSAMBLAJE', cx, cy + s - 2);
      ctx.restore();
    }

    _drawObstacle(row, col, cellSize) {
      const { cx, cy } = this._cellCenter(row, col);
      const s = cellSize * 0.37;
      const ch = s * 0.25;
      const ctx = this.ctx;

      ctx.save();
      // Drop shadow for physical volume
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(cx - s + 3, cy - s + 4, s * 2, s * 2);

      // Beveled bulkhead container
      ctx.beginPath();
      ctx.moveTo(cx - s + ch, cy - s);
      ctx.lineTo(cx + s - ch, cy - s);
      ctx.lineTo(cx + s, cy - s + ch);
      ctx.lineTo(cx + s, cy + s - ch);
      ctx.lineTo(cx + s - ch, cy + s);
      ctx.lineTo(cx - s + ch, cy + s);
      ctx.lineTo(cx - s, cy + s - ch);
      ctx.lineTo(cx - s, cy - s + ch);
      ctx.closePath();

      ctx.fillStyle = PALETTE.obstacleBody;
      ctx.fill();
      ctx.strokeStyle = PALETTE.obstacleRim;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.save();
      ctx.clip();
      ctx.strokeStyle = PALETTE.obstacleStripe;
      ctx.lineWidth = 3.5;
      for (let d = -s * 2; d <= s * 2; d += 9) {
        ctx.beginPath();
        ctx.moveTo(cx + d - s, cy - s);
        ctx.lineTo(cx + d + s, cy + s);
        ctx.stroke();
      }
      ctx.restore();

      // Inner structural cross
      ctx.strokeStyle = '#9ca3af';
      ctx.lineWidth = 1.8;
      const r = s * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx - r, cy - r);
      ctx.lineTo(cx + r, cy + r);
      ctx.moveTo(cx + r, cy - r);
      ctx.lineTo(cx - r, cy + r);
      ctx.stroke();
      ctx.restore();
    }

    _drawModule(rowPos, colPos, cellSize, docked, timeSec) {
      const { cx, cy } = this._cellCenter(rowPos, colPos);
      const r = cellSize * 0.24;
      const ctx = this.ctx;

      ctx.save();
      // Shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.beginPath();
      ctx.arc(cx + 2, cy + 3, r, 0, Math.PI * 2);
      ctx.fill();

      // RF Beacon pulse
      const halo = r * (1.35 + 0.14 * Math.sin(timeSec * 4));
      ctx.fillStyle = docked ? 'rgba(34, 197, 94, 0.24)' : PALETTE.moduleGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, halo, 0, Math.PI * 2);
      ctx.fill();

      // Hexagonal transponder chassis
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = docked ? '#14532d' : '#78350f';
      ctx.fill();
      ctx.strokeStyle = docked ? PALETTE.deliveryGreen : PALETTE.moduleGold;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Twin dipole antennas
      ctx.strokeStyle = docked ? '#86efac' : '#fde68a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy - r * 0.7);
      ctx.lineTo(cx - r * 0.65, cy - r * 1.15);
      ctx.moveTo(cx + r * 0.45, cy - r * 0.7);
      ctx.lineTo(cx + r * 0.65, cy - r * 1.15);
      ctx.stroke();

      // Core LED
      ctx.fillStyle = docked ? '#4ade80' : PALETTE.moduleCore;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.33, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    _drawRover(physics, simState, cellSize) {
      const { cx, cy } = this._cellCenter(physics.rover.y, physics.rover.x);
      const ctx = this.ctx;
      const bodyW = cellSize * 0.48;
      const bodyH = cellSize * 0.38;

      ctx.save();
      ctx.translate(cx, cy);

      // Velocity vector arrow when moving fast (physics telemetry visual)
      if (physics.rover.speed > 0.25) {
        const vx = physics.rover.vx;
        const vy = physics.rover.vy;
        const vLen = Math.min(cellSize * 0.55, Math.hypot(vx, vy) * cellSize * 0.14);
        const vAng = Math.atan2(vy, vx);
        ctx.save();
        ctx.rotate(vAng);
        ctx.strokeStyle = 'rgba(255, 90, 31, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(vLen, 0);
        ctx.lineTo(vLen - 5, -3);
        ctx.moveTo(vLen, 0);
        ctx.lineTo(vLen - 5, 3);
        ctx.stroke();
        ctx.restore();
      }

      ctx.rotate(physics.rover.angle);

      // Subtle forward optical sensor beam
      const grad = ctx.createLinearGradient(bodyW * 0.4, 0, bodyW * 1.35, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bodyW * 0.4, -bodyH * 0.18);
      ctx.lineTo(bodyW * 1.35, -bodyH * 0.55);
      ctx.lineTo(bodyW * 1.35, bodyH * 0.55);
      ctx.lineTo(bodyW * 0.4, bodyH * 0.18);
      ctx.closePath();
      ctx.fill();

      // Chassis drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(-bodyW * 0.48 + 2, -bodyH * 0.44 + 3, bodyW * 0.96, bodyH * 0.88);

      // Articulated 2-Link Telescopic Claw
      const extPx = cellSize * (0.11 + physics.claw.extension * 0.25);
      const jawSpread = cellSize * (0.04 + physics.claw.jawOpen * 0.14);
      const tipX = bodyW * 0.38 + extPx;
      const fingerLen = cellSize * 0.13;

      ctx.strokeStyle = PALETTE.clawArm;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(bodyW * 0.38, -bodyH * 0.24);
      ctx.lineTo(tipX, -jawSpread * 0.65);
      ctx.moveTo(bodyW * 0.38, bodyH * 0.24);
      ctx.lineTo(tipX, jawSpread * 0.65);
      ctx.stroke();

      ctx.strokeStyle = PALETTE.roverTrim;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tipX, -jawSpread * 0.65);
      ctx.lineTo(tipX + fingerLen * 0.7, -jawSpread);
      ctx.lineTo(tipX + fingerLen, -jawSpread * 0.42);
      ctx.moveTo(tipX, jawSpread * 0.65);
      ctx.lineTo(tipX + fingerLen * 0.7, jawSpread);
      ctx.lineTo(tipX + fingerLen, jawSpread * 0.42);
      ctx.stroke();

      ctx.fillStyle = PALETTE.clawJoint;
      ctx.beginPath();
      ctx.arc(tipX, -jawSpread * 0.65, 2.5, 0, Math.PI * 2);
      ctx.arc(tipX, jawSpread * 0.65, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // 4 Motorized Treads
      const wheelPositions = [
        [-bodyW * 0.32, -bodyH * 0.58],
        [bodyW * 0.28, -bodyH * 0.58],
        [-bodyW * 0.32, bodyH * 0.58],
        [bodyW * 0.28, bodyH * 0.58]
      ];
      const wheelW = cellSize * 0.18;
      const wheelH = cellSize * 0.1;

      wheelPositions.forEach(([wx, wy]) => {
        ctx.fillStyle = '#0f1116';
        ctx.strokeStyle = '#6b7280';
        ctx.lineWidth = 1.4;
        ctx.fillRect(wx - wheelW / 2, wy - wheelH / 2, wheelW, wheelH);
        ctx.strokeRect(wx - wheelW / 2, wy - wheelH / 2, wheelW, wheelH);

        const treadShift = ((Math.abs(physics.rover.wheelPhase) % (Math.PI * 2)) / (Math.PI * 2)) * wheelW;
        const barX = wx - wheelW / 2 + treadShift;
        ctx.strokeStyle = '#9ca3af';
        ctx.beginPath();
        ctx.moveTo(barX, wy - wheelH / 2);
        ctx.lineTo(barX, wy + wheelH / 2);
        ctx.stroke();
      });

      // Rover Chassis
      ctx.fillStyle = PALETTE.roverChassis;
      ctx.strokeStyle = simState.missionStatus === 'error' ? PALETTE.danger : PALETTE.roverTrim;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-bodyW * 0.5, -bodyH * 0.45);
      ctx.lineTo(bodyW * 0.34, -bodyH * 0.45);
      ctx.lineTo(bodyW * 0.52, -bodyH * 0.2);
      ctx.lineTo(bodyW * 0.52, bodyH * 0.2);
      ctx.lineTo(bodyW * 0.34, bodyH * 0.45);
      ctx.lineTo(-bodyW * 0.5, bodyH * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Aerospace Orange nose cowl + optical visor
      ctx.fillStyle = PALETTE.roverTrim;
      ctx.fillRect(bodyW * 0.22, -bodyH * 0.24, bodyW * 0.14, bodyH * 0.48);

      // Onboard energy bar
      const energyRatio = simState.maxEnergy > 0 ? simState.energy / simState.maxEnergy : 0;
      const barW = bodyW * 0.52;
      ctx.fillStyle = '#0b0c0f';
      ctx.fillRect(-bodyW * 0.36, -bodyH * 0.15, barW, bodyH * 0.3);
      ctx.fillStyle = energyRatio > 0.35 ? PALETTE.deliveryGreen : energyRatio > 0 ? PALETTE.moduleGold : PALETTE.danger;
      ctx.fillRect(-bodyW * 0.36, -bodyH * 0.15, barW * energyRatio, bodyH * 0.3);

      ctx.restore();
    }
  }

  const api = { ArenaRenderer };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.Renderer = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
