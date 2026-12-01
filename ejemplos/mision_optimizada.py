# Challenge #5 · Ensamblaje autónomo del cohete · VERSIÓN OPTIMIZADA
# Mismo escenario y mismos puertos que mision_inicial.py:
#   A = motor izquierdo, B = motor derecho, C = garra,
#   D = ultrasónico, E = color (mira al piso), F = fuerza (al frente).
# Ajustes respecto a la versión inicial:
#   1. Velocidad alta en tramos libres y frenado cuando el ultrasónico ve la pieza cerca.
#   2. El desvío se calcula con la distancia medida al obstáculo (no es fijo).
#   3. Tras ver el verde avanza 50 mm para centrar la pieza en la plataforma.

from hub import port, light_matrix
import motor, motor_pair, runloop
import color, color_sensor, distance_sensor, force_sensor

PAR = motor_pair.PAIR_1
GRADOS_CELDA = 409          # 200 mm por celda
GRADOS_MM = 409 / 200       # grados de rueda por milímetro
RAPIDO = 450
LENTO = 180
GIRO_VEL = 350
CENTRAR_MM = 50             # distancia del sensor de color al centro de la pieza sujeta, menos el borde de la marca
LADO_OBSTACULO_MM = 160     # tamaño de los obstáculos de la mesa
HOLGURA_MM = 120            # radio del robot + margen


async def girar(grados_robot):
    # grados_robot > 0: derecha · < 0: izquierda (180° de rueda = 90° de robot)
    ruedas = int(abs(grados_robot) * 2)
    if grados_robot > 0:
        await motor_pair.move_tank_for_degrees(PAR, ruedas, GIRO_VEL, -GIRO_VEL)
    else:
        await motor_pair.move_tank_for_degrees(PAR, ruedas, -GIRO_VEL, GIRO_VEL)


async def avanzar_mm(mm, velocidad=RAPIDO):
    await motor_pair.move_for_degrees(PAR, int(mm * GRADOS_MM), 0, velocity=velocidad)


async def acercarse_y_tocar():
    # Ultrasónico + fuerza: rápido mientras la pieza está lejos, lento al final
    motor_pair.move(PAR, 0, velocity=RAPIDO)
    while not force_sensor.pressed(port.F):
        d = distance_sensor.distance(port.D)
        if d == -1 or d < 120:
            motor_pair.move(PAR, 0, velocity=LENTO)
        await runloop.sleep_ms(10)
    motor_pair.stop(PAR)


async def llegar_a_plataforma():
    # Color: avanza hasta el verde y luego centra la pieza sobre la plataforma.
    # Fuerza: si choca antes de ver el verde, se detiene en vez de seguir esperando.
    motor_pair.move(PAR, 0, velocity=RAPIDO)
    while color_sensor.color(port.E) != color.GREEN:
        if force_sensor.pressed(port.F):
            motor_pair.stop(PAR)
            print("Contacto antes de la plataforma: misión abortada")
            return False
        await runloop.sleep_ms(10)
    motor_pair.stop(PAR)
    await avanzar_mm(CENTRAR_MM, LENTO)
    return True


async def main():
    motor_pair.pair(PAR, port.A, port.B)
    light_matrix.write("C5+")

    # --- Operación 1: integrar la sección -------------------------------
    await acercarse_y_tocar()
    await motor.run_for_degrees(port.C, 90, 400)

    distancia = distance_sensor.distance(port.D)
    print("Ultrasónico hacia la plataforma:", distancia, "mm")
    if distancia != -1 and distancia < 800:
        # Desvío medido: sensor (72 mm delante del centro) + distancia + obstáculo + holgura
        recorrido = 72 + distancia + LADO_OBSTACULO_MM + HOLGURA_MM
        print("Obstáculo a", distancia, "mm: desvío de", recorrido, "mm")
        await girar(-90)
        await avanzar_mm(200)
        await girar(90)
        await avanzar_mm(recorrido)
        await girar(90)
        await avanzar_mm(200)
        await girar(-90)

    if not await llegar_a_plataforma():
        light_matrix.write("X")
        return
    await motor.run_for_degrees(port.C, -90, 400)

    # --- Operación 2: colocar la punta ----------------------------------
    await avanzar_mm(-110)
    await girar(90)
    await avanzar_mm(200)
    await girar(-90)
    await avanzar_mm(220)
    await girar(90)
    await acercarse_y_tocar()
    await motor.run_for_degrees(port.C, 90, 400)
    await girar(180)
    if not await llegar_a_plataforma():
        light_matrix.write("X")
        return
    await motor.run_for_degrees(port.C, -90, 400)

    await avanzar_mm(-100)
    light_matrix.write("OK")


runloop.run(main())
