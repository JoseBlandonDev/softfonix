# Contribuir a Softfonix

1. Lee [`AGENTS.md`](AGENTS.md) (reglas y mapa) y [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) (entorno).
2. Crea una rama: `git checkout -b feat/mi-cambio`.
3. Haz cambios pequeños. Verifica: `npm run lint && npm run build` (web) y/o `assembleDebug` (Android).
4. Actualiza `CHANGELOG.md` y el doc afectado.
5. Abre un Pull Request usando la plantilla. Incluye: qué cambia, por qué, cómo probaste (dispositivo/modelo si aplica).

## Convenciones
- TypeScript estricto, Zod para validar payloads, Tailwind v4, iconos Lucide.
- Kotlin + Compose; sin dependencias pesadas; todo debe funcionar offline.
- Mensajes de commit: `tipo(área): resumen` (ej. `fix(android): filtra tokens en inglés`).
- Nunca datos de ejemplo/falsos. Nunca secretos.

## Reportar problemas
Usa las plantillas de Issues. Para fallos de transcripción incluye: modelo (`base-q8`/`small-q5`), distancia al profesor, frase esperada vs obtenida.
