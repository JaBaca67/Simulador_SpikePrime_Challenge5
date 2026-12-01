(function (root) {
  'use strict';

  const PYODIDE_CDN = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';
  const PYODIDE_INDEX = 'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/';

  // Real Python AST validator strictly following Challenge #4 rubric (no exec/eval)
  const PYTHON_AST_VALIDATOR_CODE = `
import ast
import json

DIRECCIONES_VALIDAS = ("norte", "sur", "este", "oeste")
FUNCIONES_PERMITIDAS = ("mover", "recoger", "entregar")

def validar_codigo_oficial(codigo: str) -> str:
    if not isinstance(codigo, str) or not codigo.strip():
        return json.dumps({
            "ok": False,
            "errorType": "validacion",
            "line": 1,
            "reason": "El editor está vacío. Escribe al menos una instrucción del robot."
        })

    try:
        tree = ast.parse(codigo)
    except SyntaxError as exc:
        return json.dumps({
            "ok": False,
            "errorType": "validacion",
            "line": exc.lineno or 1,
            "reason": f"Error de sintaxis Python: {exc.msg}."
        })

    if not tree.body:
        return json.dumps({
            "ok": False,
            "errorType": "validacion",
            "line": 1,
            "reason": "No se encontraron instrucciones ejecutables."
        })

    acciones = []
    for stmt in tree.body:
        linea = getattr(stmt, "lineno", 1)
        if not isinstance(stmt, ast.Expr):
            return json.dumps({
                "ok": False,
                "errorType": "validacion",
                "line": linea,
                "reason": "En Modo Rúbrica Oficial solo se permiten llamadas directas (sin asignaciones, bucles ni condicionales)."
            })

        call = stmt.value
        if not isinstance(call, ast.Call):
            return json.dumps({
                "ok": False,
                "errorType": "validacion",
                "line": linea,
                "reason": "Cada línea debe ser una llamada directa a mover, recoger o entregar."
            })

        if not isinstance(call.func, ast.Name):
            return json.dumps({
                "ok": False,
                "errorType": "validacion",
                "line": linea,
                "reason": "Solo se permiten llamadas directas por nombre (sin métodos ni expresiones)."
            })

        nombre = call.func.id
        if nombre not in FUNCIONES_PERMITIDAS:
            return json.dumps({
                "ok": False,
                "errorType": "validacion",
                "line": linea,
                "reason": f"Instrucción desconocida: {nombre}()."
            })

        if call.keywords:
            return json.dumps({
                "ok": False,
                "errorType": "validacion",
                "line": linea,
                "reason": f"{nombre}() no admite argumentos con nombre."
            })

        if nombre == "mover":
            if len(call.args) != 1:
                return json.dumps({
                    "ok": False,
                    "errorType": "validacion",
                    "line": linea,
                    "reason": "mover() exige exactamente 1 argumento de texto literal."
                })
            arg = call.args[0]
            if not (isinstance(arg, ast.Constant) and isinstance(arg.value, str)):
                return json.dumps({
                    "ok": False,
                    "errorType": "validacion",
                    "line": linea,
                    "reason": "El argumento de mover() debe ser una cadena literal (por ejemplo mover(\\"este\\"))."
                })
            if arg.value not in DIRECCIONES_VALIDAS:
                return json.dumps({
                    "ok": False,
                    "errorType": "validacion",
                    "line": linea,
                    "reason": f"Dirección inválida '{arg.value}'. Usa norte, sur, este u oeste."
                })
            acciones.append({"line": linea, "fn": "mover", "arg": arg.value})
        else:
            if len(call.args) != 0:
                return json.dumps({
                    "ok": False,
                    "errorType": "validacion",
                    "line": linea,
                    "reason": f"{nombre}() no recibe argumentos."
                })
            acciones.append({"line": linea, "fn": nombre, "arg": None})

    return json.dumps({"ok": True, "actions": acciones})
`;

  // Runtime Python de LEGO SPIKE Prime (App 3 + clásico `spike`) con cinemática diferencial continua,
  // tiempo simulado, sensores de fuerza/color/distancia y límites de ejecución (Challenge #5)
  const PYTHON_LAB_RUNNER_CODE = `
import io
import sys
import math
import time
import types
import json
import inspect
import traceback
import contextlib

# Límites de ejecución (Challenge #5: control de ciclos prolongados)
MAX_LAB_STEPS = 1500
MAX_TRACE_LINES = 200000
MAX_LINE_TRACE = 40000
MAX_SIM_TIME_S = 300.0

CELL_SIZE_CM = 20.0
WHEEL_CIRC_CM = 17.6
TRACK_WIDTH_CM = 17.6 / (math.pi / 2.0)  # 11.2045 cm -> 180 deg tank turn = exact 90 deg chassis turn
ROVER_RADIUS = 0.34
SUBSTEP_DT = 1.0 / 30.0   # periodo entre fotogramas de animación
PHYS_DT = 1.0 / 120.0     # paso de integración física
SENSOR_POLL_S = 0.01      # tiempo simulado que consume una lectura de sensor con los motores en marcha

# Montaje de sensores, en celdas (1 celda = 20 cm) hacia adelante desde el centro del robot
FORCE_TIP = 0.42      # punta del sensor de fuerza (puerto F)
DIST_OFFSET = 0.36    # sensor ultrasónico (puerto D)
COLOR_OFFSET = 0.30   # sensor de color mirando al piso (puerto E)
GRAB_OFFSET = 0.55    # centro de la garra (motor C)
GRAB_RADIUS = 0.22
COMP_RADIUS = 0.15
CONTACT_TOL = 0.05    # 1 cm: distancia a la que el sensor de fuerza se considera presionado
DIST_MIN_MM = 40
DIST_MAX_MM = 2000
PAD_TOLERANCE = 0.30  # 60 mm: tolerancia de alineación en la plataforma
PAD_NEAR = 0.90

# Constantes del módulo color de SPIKE App 3
COLOR_CODES = {
    "black": 0, "magenta": 1, "violet": 2, "blue": 3, "azure": 4, "turquoise": 5,
    "green": 6, "yellow": 7, "orange": 8, "red": 9, "white": 10,
}
REFLECTION = {
    "black": 8, "magenta": 35, "violet": 30, "blue": 28, "azure": 45, "turquoise": 40,
    "green": 32, "yellow": 75, "orange": 55, "red": 42, "white": 92,
}
LEGACY_COLOR_NAMES = {
    "black": "black", "magenta": "violet", "violet": "violet", "blue": "blue", "azure": "cyan",
    "turquoise": "cyan", "green": "green", "yellow": "yellow", "orange": "red", "red": "red", "white": "white",
}

DIRECCIONES = {
    "norte": (-1, 0),
    "sur": (1, 0),
    "oeste": (0, -1),
    "este": (0, 1),
}
DIR_ANGLES = {
    "este": 0.0,
    "sur": math.pi / 2.0,
    "oeste": math.pi,
    "norte": -math.pi / 2.0,
}

class _LabStopSignal(BaseException):
    pass

class _ExecLimit(BaseException):
    pass

class _NoAdmitida(AttributeError):
    pass

class _Hecho:
    # Awaitable ya resuelto: en SPIKE App 3 la orden empieza al llamarla y await espera a que termine.
    def __await__(self):
        return iter(())
    def __repr__(self):
        return "<awaitable SPIKE>"

_HECHO = _Hecho()

def ejecutar_codigo_laboratorio(codigo: str, scenario_json: str) -> str:
    scenario = json.loads(scenario_json)
    rows = scenario["rows"]
    cols = scenario["cols"]
    c5 = bool(scenario.get("challenge5"))
    unlimited = bool(scenario.get("unlimitedEnergy"))
    sonar_walls = bool(scenario.get("sonarSeesWalls", True))
    floor_color = scenario.get("floorColor", "black")
    obs_half = float(scenario.get("obstacleHalf", 0.46))
    obstacles = [(float(o[0]), float(o[1])) for o in scenario["obstacles"]]
    boxes = [(c - obs_half, r - obs_half, c + obs_half, r + obs_half, r, c) for (r, c) in obstacles]
    module_pos = [float(scenario["modulePos"][0]), float(scenario["modulePos"][1])]
    delivery_pos = [float(scenario["deliveryPos"][0]), float(scenario["deliveryPos"][1])]
    marks = scenario.get("marks", [])
    pad = scenario.get("pad")
    comps = []
    for cdef in scenario.get("components", []):
        comps.append({
            "id": cdef["id"],
            "label": cdef.get("label", cdef["id"]),
            "x": float(cdef["col"]),
            "y": float(cdef["row"]),
            "state": "disponible",
        })

    state = {
        "row": scenario["start"][0],
        "col": scenario["start"][1],
        "x": float(scenario["start"][1]),
        "y": float(scenario["start"][0]),
        "angle": 0.0,
        "heading": "este",
        "wheelPhase": 0.0,
        "clawAngle": 0.0,
        "jawOpen": 0.9,
        "extension": 0.08,
        "energy": scenario["energy"],
        "maxEnergy": scenario["energy"],
        "distAccumCells": 0.0,
        "moduleState": "disponible",
        "moduleX": float(scenario["modulePos"][1]),
        "moduleY": float(scenario["modulePos"][0]),
        "clawState": "abierta",
        "missionStatus": "en_curso",
        "errorDetail": None,
        "errorLine": None,
        "visited": [[scenario["start"][0], scenario["start"][1]]],
        "yawOffsetDeg": 0.0,
        "hubMatrixText": "",
        "log": [],
        "challenge5": c5,
        "simTimeMs": 0.0,
        "contacts": 0,
        "alignErrors": 0,
        "operations": [],
        "components": comps,
        "carrying": None,
    }
    steps = []
    clock = {"frameAcc": 0.0, "vx": 0.0, "vy": 0.0}
    wheel_deg = {"L": 0.0, "R": 0.0}
    deg_offset = {"L": 0.0, "R": 0.0}
    cont = {"rec": None, "vl": 0.0, "vr": 0.0, "t0": 0.0, "x0": 0.0, "y0": 0.0, "a0": 0.0}
    limits = {"tripped": None}
    trace = {"count": 0, "line": 1}
    # Seguimiento línea a línea para la reproducción didáctica en el editor:
    # cada entrada es [línea, tiempo_ms, pila (o 0 si no cambió), variables (o 0 si no cambiaron)].
    line_trace = []
    trace_last = {"stack": None, "vars": None}

    # Active hub port configuration (realistic SPIKE Prime ports A..F)
    ports_cfg = {
        "pair": ("A", "B"),
        "left_motor": "A",
        "right_motor": "B",
        "claw_motor": "C",
        "sonar_port": "D",
        "color_port": "E",
        "force_port": "F",
        "motor_vel": {"A": 360.0, "B": 360.0, "C": 300.0},
        "default_speed_pct": 50.0,
    }

    def _caller_line():
        frame = inspect.currentframe()
        try:
            f = frame.f_back
            while f is not None:
                if f.f_code.co_filename == "<laboratorio>":
                    return f.f_lineno
                f = f.f_back
        finally:
            del frame
        return trace["line"]

    def _check_step_limit(linea):
        if len(steps) >= MAX_LAB_STEPS:
            state["missionStatus"] = "error"
            state["errorDetail"] = f"Límite de seguridad alcanzado ({MAX_LAB_STEPS} comandos de movimiento). Posible bucle infinito."
            state["errorLine"] = linea
            raise _LabStopSignal()

    def _check_limits():
        if limits["tripped"]:
            raise _ExecLimit()
        if state["simTimeMs"] > MAX_SIM_TIME_S * 1000.0:
            limits["tripped"] = (f"Límite de tiempo simulado alcanzado ({int(MAX_SIM_TIME_S)} s). "
                                 "El programa no terminó a tiempo: revisa las condiciones de tus ciclos.")
            raise _ExecLimit()

    def _angle_to_heading(rad):
        deg = math.degrees(rad) % 360.0
        if deg < 45 or deg >= 315:
            return "este"
        if deg < 135:
            return "sur"
        if deg < 225:
            return "oeste"
        return "norte"

    def _gyro_deg():
        raw = math.degrees(state["angle"]) - state["yawOffsetDeg"]
        while raw > 180.0:
            raw -= 360.0
        while raw <= -180.0:
            raw += 360.0
        return round(raw, 1)

    def _fwd(off):
        return (state["x"] + math.cos(state["angle"]) * off,
                state["y"] + math.sin(state["angle"]) * off)

    # ---------------------------------------------------------------- sensores
    def _ray_hit_box(ox, oy, dx, dy, b):
        tmin, tmax = -1e9, 1e9
        for o, d, lo, hi in ((ox, dx, b[0], b[2]), (oy, dy, b[1], b[3])):
            if abs(d) < 1e-9:
                if o < lo or o > hi:
                    return None
            else:
                t1 = (lo - o) / d
                t2 = (hi - o) / d
                if t1 > t2:
                    t1, t2 = t2, t1
                tmin = max(tmin, t1)
                tmax = min(tmax, t2)
                if tmin > tmax:
                    return None
        if tmax < 0:
            return None
        return max(0.0, tmin)

    def _ray_hit_circle(ox, oy, dx, dy, cx, cy, r):
        fx, fy = ox - cx, oy - cy
        b = fx * dx + fy * dy
        c = fx * fx + fy * fy - r * r
        disc = b * b - c
        if disc < 0:
            return None
        s = math.sqrt(disc)
        t = -b - s
        if t < 0:
            return 0.0 if -b + s >= 0 else None
        return t

    def _ray_cells(origin_off, include_walls):
        ox, oy = _fwd(origin_off)
        dx, dy = math.cos(state["angle"]), math.sin(state["angle"])
        best = None
        for b in boxes:
            t = _ray_hit_box(ox, oy, dx, dy, b)
            if t is not None and (best is None or t < best):
                best = t
        for comp in comps:
            if comp["state"] == "a bordo":
                continue
            t = _ray_hit_circle(ox, oy, dx, dy, comp["x"], comp["y"], COMP_RADIUS)
            if t is not None and (best is None or t < best):
                best = t
        if include_walls:
            tx = ((cols + 0.5 - ox) / dx) if dx > 1e-9 else (((0.5 - ox) / dx) if dx < -1e-9 else 1e9)
            ty = ((rows + 0.5 - oy) / dy) if dy > 1e-9 else (((0.5 - oy) / dy) if dy < -1e-9 else 1e9)
            tw = max(0.0, min(tx, ty))
            if best is None or tw < best:
                best = tw
        return best

    def _raycast_cm(sensor_offset_rad=0.0):
        # Lectura heredada del Challenge #4 (cm, ve los bordes de la estación)
        t = _ray_cells(0.25, True)
        if t is None:
            return round(max(rows, cols) * 1.5 * CELL_SIZE_CM, 1)
        return round(max(0.0, t * CELL_SIZE_CM), 1)

    def _distance_mm():
        # Ultrasónico SPIKE App 3: milímetros, -1 si no hay lectura válida (fuera de 40..2000 mm)
        t = _ray_cells(DIST_OFFSET, sonar_walls)
        if t is None:
            return -1
        mm = t * CELL_SIZE_CM * 10.0
        if mm < DIST_MIN_MM or mm > DIST_MAX_MM:
            return -1
        return int(round(mm))

    def _detect_color_name():
        # Lectura heredada del Challenge #4 (por celda)
        r, c = state["row"], state["col"]
        if state["moduleState"] == "disponible" and (r, c) == (int(round(module_pos[0])), int(round(module_pos[1]))):
            return "yellow"
        if (r, c) == (int(round(delivery_pos[0])), int(round(delivery_pos[1]))):
            return "green"
        if (r, c) == tuple(scenario["start"]):
            return "blue"
        return "black"

    def _color_name():
        if not c5:
            return _detect_color_name()
        px, py = _fwd(COLOR_OFFSET)
        if px < 0.5 or px > cols + 0.5 or py < 0.5 or py > rows + 0.5:
            return "black"
        for m in reversed(marks):
            if abs(px - m["col"]) <= m.get("w", 1.0) / 2.0 and abs(py - m["row"]) <= m.get("h", 1.0) / 2.0:
                return m["color"]
        return floor_color

    def _front_info():
        # Distancia (celdas) desde la punta del sensor de fuerza al objeto sólido más cercano
        tx, ty = _fwd(FORCE_TIP)
        best = (1e9, None, None)
        for b in boxes:
            ddx = max(b[0] - tx, 0.0, tx - b[2])
            ddy = max(b[1] - ty, 0.0, ty - b[3])
            g = math.hypot(ddx, ddy)
            if g < best[0]:
                best = (g, "obstacle", (b[4], b[5]))
        for comp in comps:
            if comp["state"] in ("disponible", "suelta"):
                g = math.hypot(tx - comp["x"], ty - comp["y"]) - COMP_RADIUS
                if g < best[0]:
                    best = (max(0.0, g), "component", comp)
        gw = min(tx - 0.5, cols + 0.5 - tx, ty - 0.5, rows + 0.5 - ty)
        if gw < best[0]:
            best = (max(0.0, gw), "wall", None)
        return best

    def _force_dn():
        g = _front_info()[0]
        if g > CONTACT_TOL:
            return 0
        return int(round(30 + 70 * (1.0 - max(0.0, g) / CONTACT_TOL)))

    def _sensor_snapshot():
        return {
            "distMm": _distance_mm(),
            "color": _color_name(),
            "forceDn": _force_dn(),
        }

    # ---------------------------------------------------------------- estado y pasos
    def _snapshot_frame(vx=0.0, vy=0.0):
        f = {
            "x": round(state["x"], 4),
            "y": round(state["y"], 4),
            "angle": round(state["angle"], 4),
            "vx": round(vx, 3),
            "vy": round(vy, 3),
            "wheelPhase": round(state["wheelPhase"], 3),
            "jawOpen": round(state["jawOpen"], 3),
            "extension": round(state["extension"], 3),
            "moduleState": state["moduleState"],
            "moduleX": round(state["moduleX"], 4),
            "moduleY": round(state["moduleY"], 4),
            "energy": state["energy"],
            "sonarCm": _raycast_cm(),
            "gyroDeg": _gyro_deg(),
        }
        if c5:
            sn = _sensor_snapshot()
            f["t"] = int(state["simTimeMs"])
            f["distMm"] = sn["distMm"]
            f["color"] = sn["color"]
            f["forceDn"] = sn["forceDn"]
            f["sonarCm"] = sn["distMm"] / 10.0 if sn["distMm"] >= 0 else -1
            f["comps"] = [[round(c["x"], 3), round(c["y"], 3), c["state"]] for c in comps]
        return f

    def _resolve_collisions():
        hit = None
        min_x, max_x = 0.5 + ROVER_RADIUS, cols + 0.5 - ROVER_RADIUS
        min_y, max_y = 0.5 + ROVER_RADIUS, rows + 0.5 - ROVER_RADIUS

        if state["x"] < min_x:
            state["x"] = min_x
            hit = {"type": "wall", "targetRow": int(round(state["y"])), "targetCol": 0}
        elif state["x"] > max_x:
            state["x"] = max_x
            hit = {"type": "wall", "targetRow": int(round(state["y"])), "targetCol": cols + 1}

        if state["y"] < min_y:
            state["y"] = min_y
            hit = {"type": "wall", "targetRow": 0, "targetCol": int(round(state["x"]))}
        elif state["y"] > max_y:
            state["y"] = max_y
            hit = {"type": "wall", "targetRow": rows + 1, "targetCol": int(round(state["x"]))}

        for (obs_r, obs_c) in obstacles:
            bmin_x, bmax_x = obs_c - obs_half, obs_c + obs_half
            bmin_y, bmax_y = obs_r - obs_half, obs_r + obs_half
            cx = max(bmin_x, min(state["x"], bmax_x))
            cy = max(bmin_y, min(state["y"], bmax_y))
            dx = state["x"] - cx
            dy = state["y"] - cy
            d2 = dx * dx + dy * dy
            if d2 < (ROVER_RADIUS - 1e-6) ** 2:
                d = math.sqrt(d2) if d2 > 1e-8 else 1e-4
                nx, ny = dx / d, dy / d
                overlap = ROVER_RADIUS - d
                state["x"] += nx * overlap
                state["y"] += ny * overlap
                hit = {"type": "obstacle", "targetRow": obs_r, "targetCol": obs_c}
        return hit

    def _sync_module_attachment():
        if state["moduleState"] == "a bordo":
            off = 0.28 + state["extension"] * 0.24
            state["moduleX"] = state["x"] + math.cos(state["angle"]) * off
            state["moduleY"] = state["y"] + math.sin(state["angle"]) * off
        if state["carrying"] is not None:
            for comp in comps:
                if comp["id"] == state["carrying"]:
                    comp["x"], comp["y"] = _fwd(GRAB_OFFSET)

    def _refresh_rec(rec):
        rec["headingAfter"] = state["heading"]
        rec["toPos"] = [state["row"], state["col"]]
        rec["energyAfter"] = state["energy"]
        rec["moduleAfter"] = state["moduleState"]
        rec["clawAfter"] = state["clawState"]
        rec["sonarCm"] = _raycast_cm()
        rec["gyroDeg"] = _gyro_deg()
        rec["simTimeMs"] = int(state["simTimeMs"])
        if c5:
            rec["posMm"] = [int(round((state["x"] - 0.5) * CELL_SIZE_CM * 10.0)),
                            int(round((state["y"] - 0.5) * CELL_SIZE_CM * 10.0))]
            rec["sensors"] = _sensor_snapshot()
            rec["opsAfter"] = len(state["operations"])
            rec["contactsAfter"] = state["contacts"]

    def _push_step(linea, cmd, fn, arg, ok, reason, from_pos, frames=None, collision=None):
        rec = {
            "line": linea,
            "command": cmd,
            "fn": fn,
            "arg": arg,
            "ok": ok,
            "reason": reason,
            "fromPos": from_pos,
            "collision": collision,
            "frames": frames or [_snapshot_frame()],
        }
        _refresh_rec(rec)
        steps.append(rec)
        return rec

    def _contact_reason(hit):
        if hit["type"] == "component":
            return (f"El sensor de fuerza (puerto {ports_cfg['force_port']}) tocó la {hit['label']}: "
                    "el robot se detuvo frente a la pieza.")
        if hit["type"] == "wall":
            return "Contacto con el borde de la mesa: el robot se detuvo (los bordes son sólidos)."
        return (f"Contacto con el obstáculo en ({hit['targetRow']:g}, {hit['targetCol']:g}): "
                "el robot se detuvo porque el obstáculo es sólido.")

    def _register_contact(hit):
        if hit["type"] in ("obstacle", "wall"):
            state["contacts"] += 1

    # ---------------------------------------------------------------- cinemática
    def _simulate(duration_s, left_deg_s, right_deg_s, frames):
        v_left_cm = (left_deg_s / 360.0) * WHEEL_CIRC_CM
        v_right_cm = (right_deg_s / 360.0) * WHEEL_CIRC_CM
        v_cells = 0.5 * (v_left_cm + v_right_cm) / CELL_SIZE_CM
        omega = (v_left_cm - v_right_cm) / TRACK_WIDTH_CM  # + = clockwise/right turn in screen coords
        is_linear = abs(v_cells) * CELL_SIZE_CM > 0.2
        elapsed = 0.0
        while elapsed < duration_s - 1e-9:
            _check_limits()
            dt = min(PHYS_DT, duration_s - elapsed)
            px, py, pa = state["x"], state["y"], state["angle"]
            vx = math.cos(pa) * v_cells
            vy = math.sin(pa) * v_cells
            state["angle"] = pa + omega * dt
            state["x"] = px + vx * dt
            state["y"] = py + vy * dt
            hit = None
            blocked = False
            if c5:
                g, kind, ref = _front_info()
                if g <= 1e-9:
                    state["x"], state["y"], state["angle"] = px, py, pa
                    vx = vy = 0.0
                    blocked = True
                    if kind == "obstacle":
                        hit = {"type": "obstacle", "targetRow": ref[0], "targetCol": ref[1], "front": True}
                    elif kind == "wall":
                        hit = {"type": "wall", "targetRow": state["row"], "targetCol": state["col"], "front": True}
                    else:
                        hit = {"type": "component", "id": ref["id"], "label": ref["label"], "front": True}
                else:
                    hit = _resolve_collisions()
            else:
                hit = _resolve_collisions()

            if not blocked:
                wheel_deg["L"] += left_deg_s * dt
                wheel_deg["R"] += right_deg_s * dt
                state["wheelPhase"] += (abs(v_cells) + abs(omega) * 0.35) * dt * 10.0
            moved = math.hypot(state["x"] - px, state["y"] - py)
            elapsed += dt
            state["simTimeMs"] += dt * 1000.0
            if not unlimited:
                state["distAccumCells"] += moved
                while state["distAccumCells"] >= 0.98 and state["energy"] > 0:
                    state["distAccumCells"] -= 1.0
                    state["energy"] -= 1

            cur_r = max(1, min(rows, int(round(state["y"]))))
            cur_c = max(1, min(cols, int(round(state["x"]))))
            if [cur_r, cur_c] != state["visited"][-1]:
                state["visited"].append([cur_r, cur_c])
            state["row"], state["col"] = cur_r, cur_c
            state["heading"] = _angle_to_heading(state["angle"])
            _sync_module_attachment()
            clock["vx"], clock["vy"] = vx, vy

            clock["frameAcc"] += dt
            if clock["frameAcc"] >= SUBSTEP_DT - 1e-9:
                clock["frameAcc"] -= SUBSTEP_DT
                frames.append(_snapshot_frame(vx, vy))

            if hit:
                return hit
            if is_linear and not unlimited and state["energy"] <= 0:
                return {"type": "energy", "targetRow": state["row"], "targetCol": state["col"]}
        return None

    def _drive_differential(linea, cmd_label, left_deg_s, right_deg_s, duration_s):
        _cont_finish()
        _check_step_limit(linea)
        from_pos = [state["row"], state["col"]]
        if duration_s <= 0:
            return

        v_left_cm = (left_deg_s / 360.0) * WHEEL_CIRC_CM
        v_right_cm = (right_deg_s / 360.0) * WHEEL_CIRC_CM
        v_linear_cm = 0.5 * (v_left_cm + v_right_cm)
        omega = (v_left_cm - v_right_cm) / TRACK_WIDTH_CM

        is_linear_drive = abs(v_linear_cm) > 0.2
        if is_linear_drive and not unlimited and state["energy"] <= 0:
            reason = f"Falta de energía en ({state['row']}, {state['col']}). Motores A+B sin potencia."
            state["missionStatus"] = "error"
            state["errorDetail"] = reason
            state["errorLine"] = linea
            _push_step(linea, cmd_label, "spike_drive", None, False, reason, from_pos,
                       [_snapshot_frame()], {"type": "energy", "targetRow": state["row"], "targetCol": state["col"]})
            raise _LabStopSignal()

        x0, y0, a0 = state["x"], state["y"], state["angle"]
        frames = [_snapshot_frame()]
        collision = _simulate(duration_s, left_deg_s, right_deg_s, frames)
        frames.append(_snapshot_frame(clock["vx"], clock["vy"]))

        if collision and c5 and collision["type"] != "energy":
            _register_contact(collision)
            rec = _push_step(linea, cmd_label, "spike_drive", None, True, _contact_reason(collision), from_pos, frames,
                             collision if collision["type"] != "component" else None)
            rec["contact"] = collision
            return

        if collision:
            if collision["type"] == "obstacle":
                reason = f"Colisión física con obstáculo en ({collision['targetRow']:g}, {collision['targetCol']:g})."
            elif collision["type"] == "wall":
                reason = f"Colisión física contra el límite de la estación cerca de ({state['row']}, {state['col']})."
            else:
                reason = f"Energía agotada durante el trayecto en ({state['row']}, {state['col']})."
            state["missionStatus"] = "error"
            state["errorDetail"] = reason
            state["errorLine"] = linea
            _push_step(linea, cmd_label, "spike_drive", None, False, reason, from_pos, frames, collision)
            raise _LabStopSignal()

        dist_cm = round(math.hypot(state["x"] - x0, state["y"] - y0) * CELL_SIZE_CM, 1)
        deg_rot = round(math.degrees(state["angle"] - a0), 1)
        if abs(omega) > 0.05 and abs(v_linear_cm) < 1.0:
            reason = f"Giro diferencial {deg_rot:+.0f}° (rumbo {_gyro_deg():+.0f}°)."
        else:
            reason = f"Avance {dist_cm} cm hasta ({state['row']}, {state['col']})."
        if not unlimited:
            reason += f" Energía: {state['energy']}."
        _push_step(linea, cmd_label, "spike_drive", None, True, reason, from_pos, frames)

    # ---------------------------------------------------------------- movimiento continuo
    def _idle(dt_s):
        state["simTimeMs"] += dt_s * 1000.0
        _check_limits()

    def _cont_moving():
        return cont["rec"] is not None and (cont["vl"] != 0.0 or cont["vr"] != 0.0)

    def _cont_set(linea, label, vl, vr):
        vl, vr = float(vl), float(vr)
        if cont["rec"] is not None and cont["vl"] == vl and cont["vr"] == vr:
            return
        _cont_finish()
        if vl == 0.0 and vr == 0.0:
            return
        _check_step_limit(linea)
        rec = _push_step(linea, label, "spike_drive", None, True, "Motores en marcha (movimiento continuo).",
                         [state["row"], state["col"]], [_snapshot_frame()])
        cont.update(rec=rec, vl=vl, vr=vr, t0=state["simTimeMs"], x0=state["x"], y0=state["y"], a0=state["angle"])

    def _cont_finish(hit=None):
        rec = cont["rec"]
        if rec is None:
            return
        cont["rec"] = None
        cont["vl"] = 0.0
        cont["vr"] = 0.0
        rec["frames"].append(_snapshot_frame())
        dist_cm = math.hypot(state["x"] - cont["x0"], state["y"] - cont["y0"]) * CELL_SIZE_CM
        dturn = math.degrees(state["angle"] - cont["a0"])
        dur = (state["simTimeMs"] - cont["t0"]) / 1000.0
        if hit:
            rec["reason"] = f"{_contact_reason(hit)} (tras {dur:.2f} s de marcha)"
            rec["contact"] = hit
            if hit["type"] != "component":
                rec["collision"] = hit
        else:
            rec["reason"] = f"Movimiento continuo de {dur:.2f} s: recorrió {dist_cm:.1f} cm y giró {dturn:+.0f}°."
        _refresh_rec(rec)

    def _cont_advance(dt_s):
        if dt_s <= 0:
            return
        if not _cont_moving():
            _idle(dt_s)
            return
        rec = cont["rec"]
        hit = _simulate(dt_s, cont["vl"], cont["vr"], rec["frames"])
        if hit:
            if c5 and hit["type"] != "energy":
                _register_contact(hit)
                _cont_finish(hit)
                return
            _cont_finish(hit)
            rec["ok"] = False
            state["missionStatus"] = "error"
            state["errorDetail"] = rec["reason"]
            state["errorLine"] = rec["line"]
            raise _LabStopSignal()

    def _poll():
        _check_limits()
        if _cont_moving():
            _cont_advance(SENSOR_POLL_S)

    def _wait_until(fn):
        while not fn():
            _cont_advance(SENSOR_POLL_S)

    # ---------------------------------------------------------------- garra (motor C)
    def _record_operation(op_id, label, linea, err_mm):
        state["operations"].append({
            "id": op_id,
            "label": label,
            "line": linea,
            "timeMs": int(state["simTimeMs"]),
            "errorMm": err_mm,
        })
        if len(state["operations"]) >= 2:
            state["missionStatus"] = "completada"

    def _c5_claw(closing, linea):
        if closing:
            if state["carrying"] is not None:
                return "La garra ya sujeta una pieza."
            gx, gy = _fwd(GRAB_OFFSET)
            best = None
            for comp in comps:
                if comp["state"] in ("disponible", "suelta"):
                    d = math.hypot(comp["x"] - gx, comp["y"] - gy)
                    if d <= GRAB_RADIUS and (best is None or d < best[0]):
                        best = (d, comp)
            if best is None:
                state["clawState"] = "cerrada"
                state["jawOpen"] = 0.05
                state["extension"] = 0.08
                return "Garra cerrada sin pieza: no había ningún componente al alcance."
            comp = best[1]
            comp["state"] = "a bordo"
            state["carrying"] = comp["id"]
            state["clawState"] = "sujetando"
            state["jawOpen"] = 0.28
            state["extension"] = 0.38
            _sync_module_attachment()
            return f"Garra (motor C) sujetó la {comp['label']}."

        state["clawState"] = "abierta"
        state["jawOpen"] = 0.9
        state["extension"] = 0.08
        if state["carrying"] is None:
            return f"Garra abierta ({round(state['clawAngle'])}°)."
        comp = next(c for c in comps if c["id"] == state["carrying"])
        comp["x"], comp["y"] = _fwd(GRAB_OFFSET)
        state["carrying"] = None
        if not pad:
            comp["state"] = "suelta"
            return f"Garra abierta: soltó la {comp['label']}."
        d_pad = math.hypot(comp["x"] - float(pad["col"]), comp["y"] - float(pad["row"]))
        err_mm = int(round(d_pad * CELL_SIZE_CM * 10.0))
        tol_mm = int(round(PAD_TOLERANCE * CELL_SIZE_CM * 10.0))
        seccion_ok = any(c["id"] == "seccion" and c["state"] == "integrada" for c in comps)
        if d_pad <= PAD_TOLERANCE:
            if comp["id"] == "seccion":
                comp["state"] = "integrada"
                _record_operation("seccion", "Sección integrada", linea, err_mm)
                return f"Sección integrada en la plataforma (desvío {err_mm} mm, tolerancia {tol_mm} mm)."
            if comp["id"] == "punta" and seccion_ok:
                comp["state"] = "colocada"
                _record_operation("punta", "Punta colocada", linea, err_mm)
                return f"Punta colocada sobre la sección (desvío {err_mm} mm, tolerancia {tol_mm} mm)."
            comp["state"] = "suelta"
            state["alignErrors"] += 1
            return f"Error de ensamblaje: la {comp['label']} quedó en la plataforma sin la sección debajo."
        comp["state"] = "suelta"
        if d_pad <= PAD_NEAR:
            state["alignErrors"] += 1
            return f"Error de alineación: la {comp['label']} quedó a {err_mm} mm del centro de la plataforma (tolerancia {tol_mm} mm)."
        return f"Garra abierta: soltó la {comp['label']} fuera de la zona de ensamblaje."

    def _run_claw_motor(linea, cmd_label, target_deg, vel_deg_s=300.0):
        _cont_finish()
        _check_step_limit(linea)
        from_pos = [state["row"], state["col"]]
        vel = max(60.0, abs(float(vel_deg_s)))
        delta = target_deg - state["clawAngle"]
        duration_s = max(0.25, abs(delta) / vel)
        n_steps = max(4, int(math.ceil(duration_s / SUBSTEP_DT)))
        start_claw = state["clawAngle"]
        start_jaw = state["jawOpen"]
        start_ext = state["extension"]

        closing = target_deg > 35.0
        target_ext = 0.68 if closing else 0.72
        frames = []

        for i in range(1, n_steps + 1):
            t = i / n_steps
            state["clawAngle"] = start_claw + (target_deg - start_claw) * t
            state["simTimeMs"] += (duration_s / n_steps) * 1000.0
            if t < 0.45:
                p = t / 0.45
                state["extension"] = start_ext + (target_ext - start_ext) * p
            else:
                if closing:
                    state["jawOpen"] = max(0.05, start_jaw + (0.24 - start_jaw) * ((t - 0.45) / 0.55))
                else:
                    state["jawOpen"] = min(1.0, start_jaw + (0.92 - start_jaw) * ((t - 0.45) / 0.55))
                state["extension"] = target_ext + ((0.38 if closing else 0.08) - target_ext) * ((t - 0.45) / 0.55)
            _sync_module_attachment()
            frames.append(_snapshot_frame())
        _check_limits()

        if c5:
            reason = _c5_claw(closing, linea)
            frames.append(_snapshot_frame())
            _push_step(linea, cmd_label, "spike_claw", None, True, reason, from_pos, frames)
            return

        # Check physical pickup or release based on real world coordinates
        dist_to_mod = math.hypot(state["x"] - module_pos[1], state["y"] - module_pos[0])
        dist_to_del = math.hypot(state["x"] - delivery_pos[1], state["y"] - delivery_pos[0])

        if closing:
            if state["moduleState"] == "disponible" and dist_to_mod <= 0.62:
                state["moduleState"] = "a bordo"
                state["clawState"] = "sujetando"
                state["jawOpen"] = 0.28
                state["extension"] = 0.38
                _sync_module_attachment()
                frames.append(_snapshot_frame())
                _push_step(linea, cmd_label, "spike_claw", None, True,
                           f"Motor C cerró garra y sujetó el módulo en ({state['row']}, {state['col']}).", from_pos, frames)
            else:
                state["clawState"] = "sujetando" if state["moduleState"] == "a bordo" else "cerrada"
                if state["moduleState"] != "a bordo":
                    state["jawOpen"] = 0.05
                    state["extension"] = 0.08
                frames.append(_snapshot_frame())
                _push_step(linea, cmd_label, "spike_claw", None, True,
                           f"Motor C giró a {round(state['clawAngle'])}° (garra {state['clawState']}).", from_pos, frames)
        else:
            if state["moduleState"] == "a bordo" and dist_to_del <= 0.62:
                state["moduleState"] = "entregado"
                state["clawState"] = "abierta"
                state["jawOpen"] = 0.9
                state["extension"] = 0.08
                state["moduleX"] = delivery_pos[1]
                state["moduleY"] = delivery_pos[0]
                state["missionStatus"] = "completada"
                frames.append(_snapshot_frame())
                _push_step(linea, cmd_label, "spike_claw", None, True,
                           f"Motor C abrió garra y entregó el módulo en ({state['row']}, {state['col']}). Misión completada.", from_pos, frames)
                raise _LabStopSignal()
            elif state["moduleState"] == "a bordo":
                # Real physics: opening claw outside delivery drops the module on current cell!
                state["moduleState"] = "disponible"
                state["clawState"] = "abierta"
                state["jawOpen"] = 0.9
                state["extension"] = 0.08
                state["moduleX"] = float(state["col"])
                state["moduleY"] = float(state["row"])
                module_pos[0] = float(state["row"])
                module_pos[1] = float(state["col"])
                frames.append(_snapshot_frame())
                _push_step(linea, cmd_label, "spike_claw", None, True,
                           f"Motor C abrió garra y soltó el módulo en ({state['row']}, {state['col']}).", from_pos, frames)
            else:
                state["clawState"] = "abierta"
                state["jawOpen"] = 0.9
                state["extension"] = 0.08
                frames.append(_snapshot_frame())
                _push_step(linea, cmd_label, "spike_claw", None, True,
                           f"Motor C abrió la garra ({round(state['clawAngle'])}°).", from_pos, frames)

    def _no_admitida(modname):
        def __getattr__(name):
            if name.startswith("__"):
                raise AttributeError(name)
            raise _NoAdmitida(f"{modname}.{name} no está admitida por el simulador")
        return __getattr__

    # =========================================================================
    # REAL SPIKE PRIME API #1: SPIKE App 3 (hub, motor, motor_pair, runloop...)
    # =========================================================================
    port_mod = types.ModuleType("hub.port")
    for pname in ("A", "B", "C", "D", "E", "F"):
        setattr(port_mod, pname, pname)
    port_mod.__getattr__ = _no_admitida("port")

    class _LightMatrix:
        def write(self, text, *args, **kwargs):
            state["hubMatrixText"] = str(text)
            print(f"[HUB LED] {text}")
        def show_image(self, img, *args, **kwargs):
            state["hubMatrixText"] = str(img)
        def clear(self):
            state["hubMatrixText"] = ""
        def __getattr__(self, name):
            raise _NoAdmitida(f"light_matrix.{name} no está admitida por el simulador")

    class _MotionSensor:
        def reset_yaw(self, angle=0):
            state["yawOffsetDeg"] = math.degrees(state["angle"]) - (angle / 10.0)
        def tilt_angles(self):
            # Returns decidegrees (yaw, pitch, roll) like real SPIKE App 3 hub
            _poll()
            return (int(round(_gyro_deg() * 10)), 0, 0)
        def __getattr__(self, name):
            raise _NoAdmitida(f"motion_sensor.{name} no está admitida por el simulador")

    class _Sound:
        def beep(self, freq=440, duration=500, volume=100, *args, **kwargs):
            _cont_advance(float(duration) / 1000.0)
            return _HECHO
        def __getattr__(self, name):
            raise _NoAdmitida(f"sound.{name} no está admitida por el simulador")

    hub_mod = types.ModuleType("hub")
    hub_mod.port = port_mod
    hub_mod.light_matrix = _LightMatrix()
    hub_mod.motion_sensor = _MotionSensor()
    hub_mod.sound = _Sound()
    hub_mod.__getattr__ = _no_admitida("hub")
    sys.modules["hub"] = hub_mod
    sys.modules["hub.port"] = port_mod

    def _steering_wheels(steering, base_vel):
        s = max(-100.0, min(100.0, float(steering)))
        if s == 0:
            return base_vel, base_vel
        if s > 0:
            return base_vel, base_vel * (1.0 - s / 50.0)
        return base_vel * (1.0 + s / 50.0), base_vel

    def _side(p):
        p = str(p)
        if p == ports_cfg["left_motor"]:
            return "L"
        if p == ports_cfg["right_motor"]:
            return "R"
        return None

    motor_mod = types.ModuleType("motor")
    def _m_run_for_degrees(p, degrees, velocity=360, *args, **kwargs):
        linea = _caller_line()
        if str(p) == ports_cfg["claw_motor"]:
            _run_claw_motor(linea, f"motor.run_for_degrees(port.{p}, {degrees})", state["clawAngle"] + float(degrees), velocity)
        else:
            dur = abs(float(degrees)) / max(30.0, abs(float(velocity)))
            sgn = 1.0 if float(degrees) >= 0 else -1.0
            v = sgn * abs(float(velocity))
            if _side(p) == "L":
                _drive_differential(linea, f"motor.run_for_degrees(port.{p}, {degrees})", v, 0.0, dur)
            else:
                _drive_differential(linea, f"motor.run_for_degrees(port.{p}, {degrees})", 0.0, v, dur)
        return _HECHO

    def _m_run_to_abs(p, position, velocity=360, *args, **kwargs):
        linea = _caller_line()
        if str(p) == ports_cfg["claw_motor"]:
            _run_claw_motor(linea, f"motor.run_to_absolute_position(port.{p}, {position})", float(position), velocity)
        return _HECHO

    def _m_run_for_time(p, duration, velocity=360, *args, **kwargs):
        return _m_run_for_degrees(p, float(velocity) * (float(duration) / 1000.0), velocity)

    def _m_run(p, velocity, *args, **kwargs):
        linea = _caller_line()
        if str(p) == ports_cfg["claw_motor"]:
            _run_claw_motor(linea, f"motor.run(port.{p}, {velocity})", 90.0 if float(velocity) > 0 else 0.0, velocity)
            return None
        side = _side(p)
        vl = float(velocity) if side == "L" else (cont["vl"] if _cont_moving() else 0.0)
        vr = float(velocity) if side == "R" else (cont["vr"] if _cont_moving() else 0.0)
        _cont_set(linea, f"motor.run(port.{p}, {velocity})", vl, vr)
        return None

    def _m_stop(p, *args, **kwargs):
        linea = _caller_line()
        side = _side(p)
        if side is None or not _cont_moving():
            return None
        vl = 0.0 if side == "L" else cont["vl"]
        vr = 0.0 if side == "R" else cont["vr"]
        _cont_set(linea, f"motor.stop(port.{p})", vl, vr)
        return None

    def _m_rel_pos(p):
        if str(p) == ports_cfg["claw_motor"]:
            return int(round(state["clawAngle"]))
        side = _side(p)
        if side is None:
            return 0
        return int(round(wheel_deg[side] - deg_offset[side]))

    def _m_reset_rel(p, position=0):
        side = _side(p)
        if side is not None:
            deg_offset[side] = wheel_deg[side] - float(position)
        elif str(p) == ports_cfg["claw_motor"]:
            state["clawAngle"] = float(position)

    def _m_abs_pos(p):
        v = _m_rel_pos(p) % 360
        return v - 360 if v >= 180 else v

    def _m_velocity(p):
        side = _side(p)
        if side is None or not _cont_moving():
            return 0
        return int(cont["vl"] if side == "L" else cont["vr"])

    motor_mod.run_for_degrees = _m_run_for_degrees
    motor_mod.run_to_absolute_position = _m_run_to_abs
    motor_mod.run_for_time = _m_run_for_time
    motor_mod.run = _m_run
    motor_mod.relative_position = _m_rel_pos
    motor_mod.reset_relative_position = _m_reset_rel
    motor_mod.absolute_position = _m_abs_pos
    motor_mod.velocity = _m_velocity
    motor_mod.stop = _m_stop
    motor_mod.__getattr__ = _no_admitida("motor")
    sys.modules["motor"] = motor_mod

    motor_pair_mod = types.ModuleType("motor_pair")
    motor_pair_mod.PAIR_1 = 0
    motor_pair_mod.PAIR_2 = 1
    motor_pair_mod.PAIR_3 = 2

    def _mp_pair(pair, left_port, right_port):
        ports_cfg["left_motor"] = str(left_port)
        ports_cfg["right_motor"] = str(right_port)
        ports_cfg["pair"] = (str(left_port), str(right_port))

    def _mp_move_for_degrees(pair, degrees, steering, velocity=360, *args, **kwargs):
        linea = _caller_line()
        deg = float(degrees)
        vel = max(30.0, abs(float(velocity))) * (1.0 if deg >= 0 else -1.0)
        vl, vr = _steering_wheels(steering, vel)
        dur = abs(deg) / max(30.0, abs(float(velocity)))
        _drive_differential(linea, f"motor_pair.move_for_degrees({degrees}°, st={steering})", vl, vr, dur)
        return _HECHO

    def _mp_move_for_time(pair, duration, steering, velocity=360, *args, **kwargs):
        linea = _caller_line()
        vl, vr = _steering_wheels(steering, float(velocity))
        _drive_differential(linea, f"motor_pair.move_for_time({duration}ms)", vl, vr, float(duration) / 1000.0)
        return _HECHO

    def _mp_move_tank_for_degrees(pair, degrees, left_velocity, right_velocity, *args, **kwargs):
        linea = _caller_line()
        max_v = max(abs(float(left_velocity)), abs(float(right_velocity)), 30.0)
        dur = abs(float(degrees)) / max_v
        sgn = 1.0 if float(degrees) >= 0 else -1.0
        _drive_differential(linea, f"motor_pair.move_tank_for_degrees({degrees}°)", sgn * float(left_velocity), sgn * float(right_velocity), dur)
        return _HECHO

    def _mp_move_tank_for_time(pair, left_velocity, right_velocity, duration, *args, **kwargs):
        linea = _caller_line()
        _drive_differential(linea, f"motor_pair.move_tank_for_time({duration}ms)", float(left_velocity), float(right_velocity), float(duration) / 1000.0)
        return _HECHO

    def _mp_move(pair, steering, velocity=360, *args, **kwargs):
        linea = _caller_line()
        vl, vr = _steering_wheels(steering, float(velocity))
        _cont_set(linea, f"motor_pair.move(st={steering}, vel={velocity})", vl, vr)

    def _mp_move_tank(pair, left_velocity, right_velocity, *args, **kwargs):
        linea = _caller_line()
        _cont_set(linea, f"motor_pair.move_tank({left_velocity}, {right_velocity})", float(left_velocity), float(right_velocity))

    def _mp_stop(pair, *args, **kwargs):
        _cont_finish()

    motor_pair_mod.pair = _mp_pair
    motor_pair_mod.unpair = lambda pair: None
    motor_pair_mod.move = _mp_move
    motor_pair_mod.move_tank = _mp_move_tank
    motor_pair_mod.move_for_degrees = _mp_move_for_degrees
    motor_pair_mod.move_for_time = _mp_move_for_time
    motor_pair_mod.move_tank_for_degrees = _mp_move_tank_for_degrees
    motor_pair_mod.move_tank_for_time = _mp_move_tank_for_time
    motor_pair_mod.stop = _mp_stop
    motor_pair_mod.__getattr__ = _no_admitida("motor_pair")
    sys.modules["motor_pair"] = motor_pair_mod

    dist_mod = types.ModuleType("distance_sensor")
    def _ds_distance(p):
        _poll()
        return _distance_mm()
    dist_mod.distance = _ds_distance
    dist_mod.__getattr__ = _no_admitida("distance_sensor")
    sys.modules["distance_sensor"] = dist_mod

    force_mod = types.ModuleType("force_sensor")
    def _fs_force(p):
        _poll()
        return _force_dn()
    def _fs_pressed(p):
        _poll()
        return _front_info()[0] <= CONTACT_TOL
    def _fs_raw(p):
        _poll()
        return _force_dn() * 7
    force_mod.force = _fs_force
    force_mod.pressed = _fs_pressed
    force_mod.raw = _fs_raw
    force_mod.__getattr__ = _no_admitida("force_sensor")
    sys.modules["force_sensor"] = force_mod

    color_const_mod = types.ModuleType("color")
    for cname, code in COLOR_CODES.items():
        setattr(color_const_mod, cname.upper(), code)
    color_const_mod.UNKNOWN = -1
    color_const_mod.__getattr__ = _no_admitida("color")
    sys.modules["color"] = color_const_mod

    color_mod = types.ModuleType("color_sensor")
    def _cs_color(p):
        _poll()
        return COLOR_CODES.get(_color_name(), -1)
    def _cs_reflection(p):
        _poll()
        return REFLECTION.get(_color_name(), 0)
    def _cs_rgbi(p):
        _poll()
        refl = REFLECTION.get(_color_name(), 0)
        base = {"red": (900, 120, 110), "green": (120, 700, 200), "blue": (100, 180, 800),
                "yellow": (900, 850, 150), "white": (1000, 1000, 1000), "black": (40, 40, 40)}
        r, g, b = base.get(_color_name(), (300, 300, 300))
        return (r, g, b, int(refl * 10.24))
    color_mod.color = _cs_color
    color_mod.reflection = _cs_reflection
    color_mod.rgbi = _cs_rgbi
    color_mod.__getattr__ = _no_admitida("color_sensor")
    sys.modules["color_sensor"] = color_mod

    runloop_mod = types.ModuleType("runloop")
    def _rl_run(*coros):
        result = None
        for coro in coros:
            if not inspect.iscoroutine(coro):
                raise TypeError("runloop.run() espera una corrutina: define 'async def main():' y llama runloop.run(main())")
            try:
                while True:
                    coro.send(None)
            except StopIteration as stop:
                result = stop.value
        return result
    def _rl_sleep_ms(ms):
        _cont_advance(float(ms) / 1000.0)
        return _HECHO
    def _rl_until(fn, timeout=0):
        _wait_until(fn)
        return _HECHO
    runloop_mod.run = _rl_run
    runloop_mod.sleep_ms = _rl_sleep_ms
    runloop_mod.until = _rl_until
    runloop_mod.__getattr__ = _no_admitida("runloop")
    sys.modules["runloop"] = runloop_mod

    # =========================================================================
    # REAL SPIKE PRIME API #2: Classic spike module (PrimeHub, MotorPair...)
    # =========================================================================
    class PrimeHub:
        def __init__(self):
            self.light_matrix = _LightMatrix()
            class _LegacyMotion:
                def reset_yaw_angle(self):
                    state["yawOffsetDeg"] = math.degrees(state["angle"])
                def get_yaw_angle(self):
                    _poll()
                    return int(round(_gyro_deg()))
            self.motion_sensor = _LegacyMotion()
            self.speaker = _Sound()

    class Motor:
        def __init__(self, port):
            self.port = str(port).upper()
            self._default_speed = 50
        def set_default_speed(self, speed):
            self._default_speed = float(speed)
        def get_position(self):
            return _m_rel_pos(self.port) % 360
        def get_degrees_counted(self):
            return _m_rel_pos(self.port)
        def run_for_degrees(self, degrees, speed=None):
            linea = _caller_line()
            spd = self._default_speed if speed is None else float(speed)
            vel = abs(spd) * 7.2 if abs(spd) > 0 else 300.0
            if self.port == ports_cfg["claw_motor"]:
                _run_claw_motor(linea, f"Motor('{self.port}').run_for_degrees({degrees})", state["clawAngle"] + float(degrees), vel)
            else:
                dur = abs(float(degrees)) / max(30.0, vel)
                sgn = 1.0 if float(degrees) >= 0 else -1.0
                if self.port == ports_cfg["left_motor"]:
                    _drive_differential(linea, f"Motor('{self.port}').run_for_degrees({degrees})", sgn * vel, 0.0, dur)
                else:
                    _drive_differential(linea, f"Motor('{self.port}').run_for_degrees({degrees})", 0.0, sgn * vel, dur)
        def run_for_rotations(self, rotations, speed=None):
            self.run_for_degrees(float(rotations) * 360.0, speed=speed)
        def run_to_position(self, degrees, direction='shortest path', speed=None):
            linea = _caller_line()
            spd = self._default_speed if speed is None else float(speed)
            vel = abs(spd) * 7.2 if abs(spd) > 0 else 300.0
            if self.port == ports_cfg["claw_motor"]:
                _run_claw_motor(linea, f"Motor('{self.port}').run_to_position({degrees})", float(degrees), vel)
        def start(self, speed=None):
            spd = self._default_speed if speed is None else float(speed)
            _m_run(self.port, spd * 7.2)
        def stop(self):
            _m_stop(self.port)

    class MotorPair:
        def __init__(self, left_port, right_port):
            self.left_port = str(left_port).upper()
            self.right_port = str(right_port).upper()
            ports_cfg["left_motor"] = self.left_port
            ports_cfg["right_motor"] = self.right_port
            self._default_speed = 50.0
            self._motor_rot_cm = WHEEL_CIRC_CM
        def set_default_speed(self, speed):
            self._default_speed = float(speed)
        def set_motor_rotation(self, amount=17.6, unit='cm'):
            if unit == 'cm':
                self._motor_rot_cm = float(amount)
        def move(self, amount, unit='cm', steering=0, speed=None):
            linea = _caller_line()
            spd = self._default_speed if speed is None else float(speed)
            vel = max(30.0, abs(spd) * 7.2) * (1.0 if float(amount) >= 0 else -1.0)
            vl, vr = _steering_wheels(steering, vel)
            amt = abs(float(amount))
            if unit == 'cm':
                deg = (amt / self._motor_rot_cm) * 360.0
                dur = deg / max(30.0, abs(vel))
            elif unit == 'rotations':
                dur = (amt * 360.0) / max(30.0, abs(vel))
            elif unit == 'degrees':
                dur = amt / max(30.0, abs(vel))
            elif unit == 'seconds':
                dur = amt
            else:
                raise ValueError(f"Unidad no soportada: {unit}")
            _drive_differential(linea, f"MotorPair.move({amount}, '{unit}', st={steering})", vl, vr, dur)

        def move_tank(self, amount, unit='cm', left_speed=None, right_speed=None):
            linea = _caller_line()
            ls = self._default_speed if left_speed is None else float(left_speed)
            rs = self._default_speed if right_speed is None else float(right_speed)
            vl = ls * 7.2
            vr = rs * 7.2
            max_v = max(abs(vl), abs(vr), 30.0)
            amt = abs(float(amount))
            sgn = 1.0 if float(amount) >= 0 else -1.0
            if unit == 'cm':
                deg = (amt / self._motor_rot_cm) * 360.0
                dur = deg / max_v
            elif unit == 'rotations':
                dur = (amt * 360.0) / max_v
            elif unit == 'degrees':
                dur = amt / max_v
            elif unit == 'seconds':
                dur = amt
            else:
                raise ValueError(f"Unidad no soportada: {unit}")
            _drive_differential(linea, f"MotorPair.move_tank({amount}, '{unit}', L={ls}, R={rs})", sgn * vl, sgn * vr, dur)

        def start(self, steering=0, speed=None):
            linea = _caller_line()
            spd = self._default_speed if speed is None else float(speed)
            vl, vr = _steering_wheels(steering, spd * 7.2)
            _cont_set(linea, f"MotorPair.start(st={steering}, speed={spd:g})", vl, vr)

        def start_tank(self, left_speed, right_speed):
            linea = _caller_line()
            _cont_set(linea, f"MotorPair.start_tank({left_speed}, {right_speed})", float(left_speed) * 7.2, float(right_speed) * 7.2)

        def stop(self):
            _cont_finish()

    class DistanceSensor:
        def __init__(self, port):
            self.port = str(port).upper()
        def get_distance_cm(self, short_range=False):
            _poll()
            if not c5:
                return _raycast_cm()
            mm = _distance_mm()
            return None if mm < 0 else round(mm / 10.0, 1)
        def get_distance_percentage(self, short_range=False):
            _poll()
            if not c5:
                return min(100, int(round(_raycast_cm())))
            mm = _distance_mm()
            return None if mm < 0 else min(100, int(round(mm / 20.0)))
        def wait_for_distance_closer_than(self, distance, unit='cm', short_range=False):
            limite = float(distance) * (10.0 if unit == 'cm' else 1.0)
            _wait_until(lambda: 0 <= _distance_mm() < limite)
        def wait_for_distance_farther_than(self, distance, unit='cm', short_range=False):
            limite = float(distance) * (10.0 if unit == 'cm' else 1.0)
            _wait_until(lambda: _distance_mm() < 0 or _distance_mm() > limite)

    class ColorSensor:
        def __init__(self, port):
            self.port = str(port).upper()
        def get_color(self):
            _poll()
            if not c5:
                return _detect_color_name()
            return LEGACY_COLOR_NAMES.get(_color_name())
        def get_reflected_light(self):
            _poll()
            return REFLECTION.get(_color_name(), 0)
        def wait_until_color(self, color_name):
            _wait_until(lambda: LEGACY_COLOR_NAMES.get(_color_name()) == color_name)

    class ForceSensor:
        def __init__(self, port):
            self.port = str(port).upper()
        def is_pressed(self):
            _poll()
            return _front_info()[0] <= CONTACT_TOL
        def get_force_newton(self):
            _poll()
            return round(_force_dn() / 10.0, 1)
        def get_force_percentage(self):
            _poll()
            return _force_dn()
        def wait_until_pressed(self):
            _wait_until(lambda: _front_info()[0] <= CONTACT_TOL)
        def wait_until_released(self):
            _wait_until(lambda: _front_info()[0] > CONTACT_TOL)

    def _wait_for_seconds(seconds):
        _cont_advance(float(seconds))

    spike_mod = types.ModuleType("spike")
    spike_mod.PrimeHub = PrimeHub
    spike_mod.Motor = Motor
    spike_mod.MotorPair = MotorPair
    spike_mod.DistanceSensor = DistanceSensor
    spike_mod.ColorSensor = ColorSensor
    spike_mod.ForceSensor = ForceSensor
    spike_control_mod = types.ModuleType("spike.control")
    spike_control_mod.wait_for_seconds = _wait_for_seconds
    spike_control_mod.wait_until = lambda fn, *a, **k: _wait_until(fn)
    spike_mod.control = spike_control_mod
    sys.modules["spike"] = spike_mod
    sys.modules["spike.control"] = spike_control_mod
    sys.modules.pop("spike_orbital", None)

    env = {
        "__name__": "__main__",
        "__builtins__": __builtins__,
        "PrimeHub": PrimeHub,
        "MotorPair": MotorPair,
        "Motor": Motor,
        "DistanceSensor": DistanceSensor,
        "ColorSensor": ColorSensor,
        "ForceSensor": ForceSensor,
    }

    API_SIMPLIFICADA = {
        "mover": 'motores.move(20, "cm", speed=50)',
        "avanzar": 'motores.move(20, "cm", speed=50)',
        "girar_derecha": 'motores.move_tank(180, "degrees", left_speed=40, right_speed=-40)',
        "girar_izquierda": 'motores.move_tank(180, "degrees", left_speed=-40, right_speed=40)',
        "recoger": "garra.run_for_degrees(90, speed=40)",
        "cerrar_garra": "garra.run_for_degrees(90, speed=40)",
        "entregar": "garra.run_for_degrees(-90, speed=40)",
        "abrir_garra": "garra.run_for_degrees(-90, speed=40)",
        "distancia": "sonar.get_distance_cm()",
        "hay_obstaculo": "sonar.get_distance_cm() < 16",
        "posicion": None, "energia": None, "estado_modulo": None,
        "estado_garra": None, "mapa": None, "Rover": None,
    }

    MODULOS_ADMITIDOS = "hub, motor, motor_pair, runloop, color, color_sensor, distance_sensor, force_sensor (o el clásico spike)"

    def _explicar_error(exc):
        base = f"{type(exc).__name__}: {exc}"
        nombre = getattr(exc, "name", None)
        if isinstance(exc, NameError) and nombre in API_SIMPLIFICADA:
            sugerencia = API_SIMPLIFICADA[nombre]
            texto = (f"{nombre}() no existe en un Hub SPIKE Prime real; solo se acepta en el modo Rúbrica AST. "
                     "En Python 3 Real usa la API de SPIKE")
            return texto + (f", por ejemplo: {sugerencia}." if sugerencia else
                            " (from spike import PrimeHub, MotorPair, Motor, DistanceSensor, ColorSensor).")
        if isinstance(exc, ImportError) and nombre == "spike_orbital":
            return ("El módulo spike_orbital no existe en SPIKE Prime. Usa "
                    "'from spike import PrimeHub, MotorPair, Motor, DistanceSensor, ColorSensor' "
                    "o la API de la App 3 ('from hub import port' + 'import motor_pair, runloop').")
        if isinstance(exc, _NoAdmitida):
            return f"Llamada no admitida: {exc}. Consulta la lista de llamadas admitidas (README o Referencia API)."
        if isinstance(exc, ModuleNotFoundError):
            return f"El módulo '{nombre}' no está disponible en el simulador. Módulos SPIKE admitidos: {MODULOS_ADMITIDOS}."
        if isinstance(exc, ImportError):
            return f"Importación no admitida: {exc}. Módulos SPIKE admitidos: {MODULOS_ADMITIDOS}."
        if isinstance(exc, AttributeError):
            return f"Llamada no admitida o atributo inexistente: {exc}."
        if isinstance(exc, TypeError):
            return f"Argumentos incorrectos: {exc}."
        return base

    def _tracer(frame, event, arg):
        if frame.f_code.co_filename != "<laboratorio>":
            return None
        return _local_tracer

    def _trace_vars(frame):
        out = {}
        try:
            items = list(frame.f_locals.items())
        except Exception:
            return out
        for k, v in items:
            if k.startswith("_") or len(out) >= 12:
                continue
            if v is None or isinstance(v, bool):
                out[k] = repr(v)
            elif isinstance(v, int):
                out[k] = str(v)
            elif isinstance(v, float):
                out[k] = f"{v:.4g}"
            elif isinstance(v, str):
                out[k] = repr(v[:28])
            elif isinstance(v, (list, tuple)) and len(v) <= 6 and all(isinstance(x, (int, float, str)) for x in v):
                out[k] = repr(v)[:48]
        return out

    def _trace_record(frame):
        # Pila de llamadas: la función actual y, para las que la llamaron, la línea desde donde lo hicieron
        # (por ejemplo "main@69 › girar_izquierda").
        names = []
        fr = frame
        while fr is not None and len(names) < 8:
            if fr.f_code.co_filename == "<laboratorio>":
                n = fr.f_code.co_name
                n = "módulo" if n == "<module>" else ("lambda" if n == "<lambda>" else n)
                names.append(n if not names else n + "@" + str(fr.f_lineno))
            fr = fr.f_back
        if len(names) > 1 and names[-1].startswith("módulo"):
            names.pop()
        stack = " › ".join(reversed(names))
        entry = [frame.f_lineno, int(state["simTimeMs"]), 0, 0]
        if stack != trace_last["stack"]:
            trace_last["stack"] = stack
            entry[2] = stack
        if not frame.f_code.co_name.startswith("<") or frame.f_code.co_name == "<module>":
            vs = _trace_vars(frame)
            if vs != trace_last["vars"]:
                trace_last["vars"] = vs
                entry[3] = vs
        line_trace.append(entry)

    def _local_tracer(frame, event, arg):
        if event == "line":
            trace["line"] = frame.f_lineno
            trace["count"] += 1
            if len(line_trace) < MAX_LINE_TRACE:
                _trace_record(frame)
            if trace["count"] > MAX_TRACE_LINES and not limits["tripped"]:
                limits["tripped"] = (f"Límite de ejecución alcanzado ({MAX_TRACE_LINES} líneas ejecutadas). "
                                     "Posible ciclo infinito: agrega una condición de salida o un runloop.sleep_ms().")
                raise _ExecLimit()
        return _local_tracer

    def _c5_summary():
        ops = state["operations"]
        t = state["simTimeMs"] / 1000.0
        ops_txt = ", ".join(op["label"] for op in ops) if ops else "ninguna"
        metrics = (f"Tiempo simulado {t:.1f} s · Operaciones {len(ops)}/2 ({ops_txt}) · "
                   f"Contactos {state['contacts']} · Errores de alineación {state['alignErrors']}.")
        if state["missionStatus"] == "error":
            return "Misión detenida por error", f"Línea {state['errorLine']}: {state['errorDetail']} {metrics}"
        if len(ops) >= 2:
            state["missionStatus"] = "completada"
            return "Misión completada", metrics
        state["missionStatus"] = "incompleta"
        return "Misión incompleta", metrics

    def _finish_output(stdout_text):
        state["log"] = [{k: v for k, v in rec.items() if k != "frames"} for rec in steps]
        state["simTimeMs"] = int(state["simTimeMs"])
        if c5:
            title, detail = _c5_summary()
            state["summaryTitle"] = title
            state["summaryDetail"] = detail
            align_mm = [op["errorMm"] for op in state["operations"]]
            state["metrics"] = {
                "simTimeS": round(state["simTimeMs"] / 1000.0, 2),
                "operations": len(state["operations"]),
                "operationLabels": [op["label"] for op in state["operations"]],
                "contacts": state["contacts"],
                "alignErrors": state["alignErrors"],
                "alignMmTotal": sum(align_mm),
                "steps": len(steps),
                "linesExecuted": trace["count"],
            }
        return json.dumps({
            "ok": True,
            "steps": steps,
            "finalState": state,
            "stdout": stdout_text,
            "lineTrace": line_trace,
            "printEvents": print_events,
            "lineTraceTruncated": trace["count"] > len(line_trace),
            "endTimeMs": int(state["simTimeMs"]),
        })

    print_events = []

    class _SalidaConLinea(io.StringIO):
        # Guarda en qué entrada del seguimiento ocurrió cada print, para mostrarlo en su momento.
        def write(self, s):
            if s:
                print_events.append([len(line_trace) - 1, s])
            return super().write(s)

    stdout_buf = _SalidaConLinea()
    try:
        compiled = compile(codigo, "<laboratorio>", "exec")
    except SyntaxError as exc:
        return json.dumps({
            "ok": False,
            "errorType": "validacion",
            "line": exc.lineno or 1,
            "reason": f"Error de sintaxis Python: {exc.msg}.",
            "stdout": "",
        })

    sys.settrace(_tracer)
    try:
        with contextlib.redirect_stdout(stdout_buf):
            exec(compiled, env, env)
        sys.settrace(None)
        _cont_finish()
    except _LabStopSignal:
        sys.settrace(None)
    except _ExecLimit:
        sys.settrace(None)
        _cont_finish()
        state["missionStatus"] = "error"
        state["errorDetail"] = limits["tripped"]
        state["errorLine"] = trace["line"]
    except Exception as exc:
        sys.settrace(None)
        _cont_finish()
        tb = traceback.extract_tb(exc.__traceback__)
        user_frames = [f for f in tb if f.filename == "<laboratorio>"]
        err_line = user_frames[-1].lineno if user_frames else trace["line"]
        state["missionStatus"] = "error"
        state["errorDetail"] = _explicar_error(exc)
        state["errorLine"] = err_line
    finally:
        sys.settrace(None)

    return _finish_output(stdout_buf.getvalue())
`;

  function validateOfficialFallbackJS(code) {
    if (typeof code !== 'string' || !code.trim()) {
      return {
        ok: false,
        errorType: 'validacion',
        line: 1,
        reason: 'El editor está vacío. Escribe al menos una instrucción del robot.'
      };
    }

    const lines = code.split(/\r?\n/);
    const actions = [];
    const allowedDirs = new Set(['norte', 'sur', 'este', 'oeste']);

    for (let i = 0; i < lines.length; i += 1) {
      const lineNum = i + 1;
      const raw = lines[i];
      const stripped = raw.replace(/#.*$/, '').trim();
      if (!stripped) continue;

      if (/^(for|while|if|elif|else|def|class|import|from|return|try|except|with)\b/.test(stripped) || /=/.test(stripped)) {
        return {
          ok: false,
          errorType: 'validacion',
          line: lineNum,
          reason: 'En Modo Rúbrica Oficial solo se permiten llamadas directas (sin asignaciones, bucles ni condicionales).'
        };
      }

      const callMatch = stripped.match(/^([A-Za-z_]\w*)\s*\((.*)\)\s*$/);
      if (!callMatch) {
        return {
          ok: false,
          errorType: 'validacion',
          line: lineNum,
          reason: 'Error de sintaxis o expresión no permitida. Usa mover("dir"), recoger() o entregar().'
        };
      }

      const fn = callMatch[1];
      const argsStr = callMatch[2].trim();

      if (fn !== 'mover' && fn !== 'recoger' && fn !== 'entregar') {
        return {
          ok: false,
          errorType: 'validacion',
          line: lineNum,
          reason: `Instrucción desconocida: ${fn}().`
        };
      }

      if (/\w+\s*=/.test(argsStr)) {
        return {
          ok: false,
          errorType: 'validacion',
          line: lineNum,
          reason: `${fn}() no admite argumentos con nombre.`
        };
      }

      if (fn === 'mover') {
        const strMatch = argsStr.match(/^(["'])(.*)\1$/);
        if (!strMatch) {
          return {
            ok: false,
            errorType: 'validacion',
            line: lineNum,
            reason: 'mover() exige exactamente 1 argumento de texto literal (por ejemplo mover("este")).'
          };
        }
        const dir = strMatch[2];
        if (!allowedDirs.has(dir)) {
          return {
            ok: false,
            errorType: 'validacion',
            line: lineNum,
            reason: `Dirección inválida '${dir}'. Usa norte, sur, este u oeste.`
          };
        }
        actions.push({ line: lineNum, fn: 'mover', arg: dir });
      } else {
        if (argsStr !== '') {
          return {
            ok: false,
            errorType: 'validacion',
            line: lineNum,
            reason: `${fn}() no recibe argumentos.`
          };
        }
        actions.push({ line: lineNum, fn, arg: null });
      }
    }

    if (actions.length === 0) {
      return {
        ok: false,
        errorType: 'validacion',
        line: 1,
        reason: 'No se encontraron instrucciones ejecutables.'
      };
    }

    return { ok: true, actions };
  }

  class PythonEngine {
    constructor() {
      this.pyodide = null;
      this.status = 'idle';
      this.listeners = new Set();
      this.initPromise = null;
    }

    onStatusChange(cb) {
      this.listeners.add(cb);
      cb(this.status);
      return () => this.listeners.delete(cb);
    }

    _setStatus(status) {
      this.status = status;
      this.listeners.forEach((cb) => cb(status));
    }

    _loadScript(src) {
      return new Promise((resolve, reject) => {
        if (typeof root.loadPyodide === 'function') {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('No se pudo descargar Pyodide CDN'));
        document.head.appendChild(script);
      });
    }

    async init() {
      if (this.pyodide) return 'ready';
      if (this.initPromise) return this.initPromise;

      this._setStatus('loading');
      this.initPromise = (async () => {
        try {
          await this._loadScript(PYODIDE_CDN);
          const py = await root.loadPyodide({ indexURL: PYODIDE_INDEX });
          await py.runPythonAsync(PYTHON_AST_VALIDATOR_CODE);
          await py.runPythonAsync(PYTHON_LAB_RUNNER_CODE);
          this.pyodide = py;
          this._setStatus('ready');
          return 'ready';
        } catch (err) {
          console.warn('Pyodide no disponible, activando respaldo AST local:', err);
          this._setStatus('fallback');
          return 'fallback';
        }
      })();

      return this.initPromise;
    }

    async validateOfficial(code) {
      if (this.status === 'idle' || this.status === 'loading') {
        await this.init();
      }
      if (this.pyodide) {
        this.pyodide.globals.set('_user_code_input', code);
        const rawJson = await this.pyodide.runPythonAsync('validar_codigo_oficial(_user_code_input)');
        return JSON.parse(rawJson);
      }
      return validateOfficialFallbackJS(code);
    }

    async runLab(code, scenario) {
      if (this.status === 'idle' || this.status === 'loading') {
        await this.init();
      }
      if (!this.pyodide) {
        return {
          ok: false,
          errorType: 'validacion',
          line: 1,
          reason: 'Python 3 nativo requiere conexión a internet para cargar Pyodide. Usa el Modo Rúbrica Oficial o verifica tu conexión.'
        };
      }
      this.pyodide.globals.set('_lab_code_input', code);
      this.pyodide.globals.set('_lab_scenario_input', JSON.stringify(scenario));
      const rawJson = await this.pyodide.runPythonAsync('ejecutar_codigo_laboratorio(_lab_code_input, _lab_scenario_input)');
      return JSON.parse(rawJson);
    }
  }

  const api = {
    PYTHON_AST_VALIDATOR_CODE,
    PYTHON_LAB_RUNNER_CODE,
    validateOfficialFallbackJS,
    PythonEngine
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.SimApp = root.SimApp || {};
    root.SimApp.PythonEngine = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
