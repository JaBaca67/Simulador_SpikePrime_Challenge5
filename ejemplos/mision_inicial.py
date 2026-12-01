# Challenge #5 · Ensamblaje autónomo del cohete · VERSIÓN INICIAL
# Escenario: "Cohete C#5" (mesa de 1600 x 1000 mm, celdas de 200 mm).
# Puertos: A = motor izquierdo, B = motor derecho, C = garra,
#          D = ultrasónico, E = color (mira al piso), F = fuerza (al frente).
# Operaciones: 1) integrar la sección en la plataforma verde
#              2) colocar la punta sobre la sección.

from hub import port, light_matrix
import motor, motor_pair, runloop
import color, color_sensor, distance_sensor, force_sensor

PAR = motor_pair.PAIR_1
GRADOS_CELDA = 409      # 200 mm / 176 mm por vuelta de rueda * 360
VELOCIDAD = 200         # grados/s, prudente
GIRO = 180              # grados de rueda para girar 90° en el sitio


async def girar_derecha():
    await motor_pair.move_tank_for_degrees(PAR, GIRO, 200, -200)


async def girar_izquierda():
    await motor_pair.move_tank_for_degrees(PAR, GIRO, -200, 200)


async def avanzar_celdas(celdas):
    await motor_pair.move_for_degrees(PAR, int(celdas * GRADOS_CELDA), 0, velocity=VELOCIDAD)


async def avanzar_hasta_tocar():
    # Sensor de fuerza: avanza hasta que la pieza presiona el sensor
    motor_pair.move(PAR, 0, velocity=VELOCIDAD)
    while not force_sensor.pressed(port.F):
        await runloop.sleep_ms(10)
    motor_pair.stop(PAR)


async def avanzar_hasta_color(objetivo):
    # Sensor de color: avanza hasta ver la marca objetivo bajo el robot
    motor_pair.move(PAR, 0, velocity=VELOCIDAD)
    while color_sensor.color(port.E) != objetivo:
        await runloop.sleep_ms(10)
    motor_pair.stop(PAR)


async def cerrar_garra():
    await motor.run_for_degrees(port.C, 90, 300)


async def abrir_garra():
    await motor.run_for_degrees(port.C, -90, 300)


async def main():
    motor_pair.pair(PAR, port.A, port.B)
    light_matrix.write("C5")

    # --- Operación 1: integrar la sección -------------------------------
    await avanzar_hasta_tocar()
    print("Fuerza al tocar la sección:", force_sensor.force(port.F), "dN")
    await cerrar_garra()

    distancia = distance_sensor.distance(port.D)
    print("Ultrasónico hacia la plataforma:", distancia, "mm")
    if distancia != -1 and distancia < 800:
        # Hay un obstáculo en la ruta: desvío fijo por la fila de arriba
        print("Obstáculo detectado: rodeando por el norte")
        await girar_izquierda()
        await avanzar_celdas(1)
        await girar_derecha()
        await avanzar_celdas(3.5)
        await girar_derecha()
        await avanzar_celdas(1)
        await girar_izquierda()

    await avanzar_hasta_color(color.GREEN)
    await abrir_garra()

    # --- Operación 2: colocar la punta ----------------------------------
    await avanzar_celdas(-0.3)            # retrocede sin chocar el obstáculo
    await girar_derecha()                 # mirando al sur
    await avanzar_celdas(1)
    await girar_izquierda()               # mirando al este
    await avanzar_celdas(1.1)             # queda sobre la columna de la plataforma
    await girar_derecha()                 # mirando al sur, hacia la punta
    await avanzar_hasta_tocar()
    await cerrar_garra()
    await girar_derecha()
    await girar_derecha()                 # media vuelta: mirando al norte
    await avanzar_hasta_color(color.GREEN)
    await abrir_garra()

    await avanzar_celdas(-0.5)
    light_matrix.write("OK")


runloop.run(main())
