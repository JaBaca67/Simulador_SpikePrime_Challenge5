# Reto Marte · Cráter Jezero · solución de referencia
# Mapa "Marte" del simulador. El ultrasónico decide si hay que desviarse de la roca.

from hub import port, light_matrix
import motor, motor_pair, runloop
import color, color_sensor, distance_sensor, force_sensor

PAR = motor_pair.PAIR_1
GRADOS_MM = 409 / 200       # grados de rueda por milímetro (409° = 200 mm)
RAPIDO = 450
LENTO = 180
GIRO_VEL = 350
CENTRAR_MM = 50             # centra la pieza sobre la plataforma después de ver el verde


async def girar(grados_robot):
    # grados_robot > 0: derecha · < 0: izquierda (180° de rueda = 90° de robot)
    ruedas = int(abs(grados_robot) * 2)
    if grados_robot > 0:
        await motor_pair.move_tank_for_degrees(PAR, ruedas, GIRO_VEL, -GIRO_VEL)
    else:
        await motor_pair.move_tank_for_degrees(PAR, ruedas, -GIRO_VEL, GIRO_VEL)


async def avanzar_mm(mm, velocidad=RAPIDO):
    await motor_pair.move_for_degrees(PAR, int(mm * GRADOS_MM), 0, velocity=velocidad)


async def cerrar_garra():
    await motor.run_for_degrees(port.C, 90, 400)


async def abrir_garra():
    await motor.run_for_degrees(port.C, -90, 400)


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
    # Color: avanza hasta el verde y centra la pieza; si toca algo antes, se detiene
    motor_pair.move(PAR, 0, velocity=RAPIDO)
    while color_sensor.color(port.E) != color.GREEN:
        if force_sensor.pressed(port.F):
            motor_pair.stop(PAR)
            print("Contacto antes de la plataforma")
            return False
        await runloop.sleep_ms(10)
    motor_pair.stop(PAR)
    await avanzar_mm(CENTRAR_MM, LENTO)
    return True


async def main():
    motor_pair.pair(PAR, port.A, port.B)
    light_matrix.write("MARTE")

    await acercarse_y_tocar()
    await cerrar_garra()

    distancia = distance_sensor.distance(port.D)
    print("Roca al frente a", distancia, "mm")
    if distancia != -1 and distancia < 600:
        # Desvío por el norte: dos celdas arriba y luego al este, por el pasillo entre rocas
        await girar(-90)
        await avanzar_mm(400)
        await girar(90)
        await avanzar_mm(1114)
        await girar(-90)
    else:
        await avanzar_mm(1114)
        await girar(-90)
        await avanzar_mm(400)

    if not await llegar_a_plataforma():
        return
    await abrir_garra()

    # Punta: al sur de la plataforma
    await avanzar_mm(-110)
    await girar(180)
    await acercarse_y_tocar()
    await cerrar_garra()
    await girar(180)
    if not await llegar_a_plataforma():
        return
    await abrir_garra()
    await avanzar_mm(-100)
    light_matrix.write("OK")


runloop.run(main())
