# RoamAtlas

Interactive 3D Travel Atlas, Itinerary Reliver, Map, Hotel & Flight Board, Photo Vault, and Expense Ledger built for **Cloudflare Workers (Free Tier)**.

## Features

- **Interactive Three.js 3D Journey Stage**:
  - **3D Seto Inland Sea Living Diorama**: Animated 3D HK Express jet plane, Nissan Kicks e-POWER SUV, Seto passenger ferry with steam puffs, Naoshima e-Bike, Sanyo Shinkansen bullet train, flapping Orizuru paper crane, Simose floating glass cubes, Onomichi Senkoji ropeway + calico cat, and Naoshima Yellow & Red Spotted Pumpkins — with Daylight / Golden Sunset / Starry Night modes and a 6-Day Movie Tour.
  - **3D Flight Globe**: Procedural offline world globe with glowing great-circle flight arcs and an animated 3D jet flying between origin and destination airports for every trip in your passport.
- **Interactive Geographic Map (Leaflet)**: Color-coded day routes, custom numbered pins, hotel & museum popups, and bidirectional sync with the itinerary.
- **Day-by-Day Memory Timeline**: Pre-loaded with the 6-day **Hiroshima · Onomichi · Naoshima (Oct 19–24, 2026)** trip, editable memory notes, Visited / Skipped / Planned toggles, inline photo attachments, and Add Stop support.
- **Stays, Boarding Passes & Driving Guide**: Full flight history, 4 hotel stays with per-night & total HKD prices, and collapsible Japan driving tips synced from Notion.
- **Expense Ledger & Shareable Trip Postcard**: Full HKD breakdown, optional "Include Bu petsitter" toggle, G vs. J 50/50 settlement split, HKD/JPY expense entry, Copy Text summary, and Download PNG Postcard.
- **Multi-Trip Passport + IndexedDB Photo Vault**: Add unlimited future trips, store auto-compressed photos locally in IndexedDB with zero paid storage required, and export/import full JSON backups.

## Local Development

```bash
npm install
npm run dev
```

## Build & Deploy to Cloudflare Workers (Free Tier)

```bash
npm run build
npx cf deploy
```
