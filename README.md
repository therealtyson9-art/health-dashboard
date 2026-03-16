# Health Dashboard

Dashboard local para visualizar datos de salud de Apple Health en un solo lugar.

Fork de [alexcohennyc/health-dashboard](https://github.com/alexcodennyc/health-dashboard), adaptado para Apple Health en lugar de Oura Ring.

## Stack

- **Next.js 16** + TypeScript
- **SQLite** (better-sqlite3, sin servidor externo)
- **Tailwind v4** + SVG charts (sin librerías externas)
- **SWR** para revalidación automática

## Features

- 📊 **Dashboard** — Calorías, pasos, sueño, peso, entrenamientos
- ❤️ **Recovery** — Score de recuperación, HRV, FCR, SpO₂ con tendencias 30 días
- 📋 **Daily Log** — Historial por día
- 🩸 **Blood Work** — Resultados de laboratorio
- 🔄 **Sync** — Ingest automático desde archivos Apple Health

## Setup

```bash
npm install

# Genera datos de ejemplo para desarrollo
npm run sample-data

# O apunta a tus datos reales
cp .env.example .env.local
# Edita HEALTH_DATA_DIR en .env.local

# Inicia el dashboard
npm run dev
```

Abre http://localhost:3000

## Estructura de datos

Coloca los archivos en `HEALTH_DATA_DIR` (default: `./data/apple-health/`):

| Archivo | Contenido |
|---|---|
| `health_*.json` | Métricas Apple Health (HR, HRV, steps, sueño, SpO₂) |
| `daily_*.jsonl` | Workouts — una línea JSON por entrenamiento |
| `recovery_scores.json` | Recovery scores pre-calculados (opcional) |

Ver `data/apple-health/README.md` para detalles de formato.

## Variables de entorno

```bash
# .env.local
HEALTH_DATA_DIR=/ruta/a/tus/datos   # default: ./data/apple-health
GEMINI_API_KEY=tu-key               # para OCR (futuro)
```

## Deployment en Hetzner

```bash
npm run build
npm start
# o con PM2:
pm2 start npm --name health-dashboard -- start
```

Servir en el puerto deseado con NGINX reverse proxy.

## Sync

El botón **Sync All** en la sidebar corre en orden:
1. `POST /api/sync-apple-health` — Lee `health_*.json` → SQLite
2. `POST /api/sync-workouts` — Lee `daily_*.jsonl` → SQLite
3. `POST /api/sync-recovery` — Calcula/lee recovery scores → SQLite
