# CLAUDE.md · Simulador SPIKE Prime · Challenge #5

Este repositorio es la **entrega del Challenge #5 (trabajo final)** de Fundamentos de Robótica.
Parte del simulador terminado en el **Challenge #4**. Ese repositorio, `C:\Simulador_SpikePrime_IntRobotica`, no se modifica.
El primer commit (`51be69c`) es una copia exacta de su commit `4c85764`. Todo cambio posterior es trabajo del Challenge #5 y sirve como evidencia de "qué se conservó y qué se adaptó".

## Contexto que debes cargar
- Requisitos, plan y arquitectura: @AGENTS.md
- Historia y decisiones del Challenge #4: @Documentación/Contexto_Challenge_4.md
- Enunciado oficial del Challenge #5 (incluye la rúbrica de 40 pts): `Documentación/Trabajo final · Challenge #5 _ Fundamentos de Robótica.html`. Léelo si necesitas el texto exacto.

## Estado al iniciar (2026-11-30)
- El Challenge #4 está terminado. Su simulador tiene cinemática diferencial, la API clásica `from spike import ...` y parte de la API App 3 (`motor_pair`, `runloop`).
- Avance del Challenge #5: sensores, escenario editable, misión y documentación implementados. Ver la sección "Estado" en AGENTS.md.
- **Fecha límite: 1 de diciembre de 2026.** Prioriza lo que más puntos da: sensor de fuerza, editor de obstáculos y misión con los 3 sensores.

## Cómo trabajar con el usuario
- Responde siempre en español.
- El usuario puede repartir el trabajo entre Claude y Codex. Codex sigue AGENTS.md; mantén ese archivo actualizado cuando cambien los requisitos o la arquitectura.
- Antes de decisiones grandes (arquitectura, diseño visual, entrega), presenta opciones breves. Los detalles rutinarios resuélvelos tú.

## Comandos
- Servidor local: `python -m http.server 8080` y abrir http://localhost:8080.
- Pruebas: `node tests/verify_simulator.mjs`.
