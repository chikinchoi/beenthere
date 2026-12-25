# beenThere

Interactive 3D Travel Journal, Satellite Flight Globe, 3D City Maps, Per-Day 3D Highlights & Expense Tracker built for **Cloudflare Workers (Free Tier)**.

## Trips Included

1. **Hiroshima · Onomichi · Naoshima (2026)** — 6 Days · HKG ✈ HIJ
2. **Melbourne · Great Ocean Road (2025)** — 9 Days · HKG ✈ MEL
3. **Hokkaido · Biei · Niseko (2024)** — 7 Days · HKG ✈ CTS

## Features

- **Real 3D Satellite & Vector Flight Globe (MapLibre GL)** — Animated plane flying the curved great-circle flight path from Hong Kong to every destination, with a 1-tap **Fly** replay swoop.
- **Dedicated Page Per Day + Per-Day 3D Highlight Models** — Every day has its own interactive 3D spot spotlight, compact hotel strip, clean route list, photo uploads, and tilted **3D Map** (3D City / Satellite toggle + 1-tap **Google Maps** links).
- **Single Clean Expenses Page** — Total, per-person, category bar, and Item → HKD amount list + Share PNG postcard.

## Build & Deploy

```bash
npm install
npm run build
npx cf deploy
```
