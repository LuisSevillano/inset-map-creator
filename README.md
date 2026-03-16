# Inset Map Creator

Interactive web tool to build synchronized inset maps from a live map viewport, a loaded GeoJSON bounding box, or a manually drawn area. The app exports clean SVG output for editorial and design workflows.

Live URL: https://luissevillano.net/inset-map-creator

## Features

- Synchronized main map + inset preview
- Two inset modes: `Globe` and `Region`
- GeoJSON drag-and-drop support for project bounds
- Manual bounding-box drawing directly on the map
- Center map by latitude/longitude input
- Inset styling controls (sea, land, borders, graticule, bounding box)
- One-click SVG export
- Bilingual UI routes (`/` in English, `/es` in Spanish)

## Tech Stack

- [SvelteKit](https://kit.svelte.dev/) (static build)
- [MapLibre GL JS](https://maplibre.org/)
- [D3 Geo](https://d3js.org/d3-geo)
- [TopoJSON](https://github.com/topojson/topojson)
- [mapshaper](https://github.com/mbloch/mapshaper) for boundary preprocessing

## Requirements

- Node.js 20+
- npm 10+

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (usually `http://localhost:5173`).

## Available Scripts

- `npm run dev` - Start local development server
- `npm run check` - Run Svelte type and diagnostics checks
- `npm run build` - Create static production build in `build/`
- `npm run preview` - Preview the production build locally
- `npm run data:build` - Rebuild TopoJSON boundaries
- `npm run data:verify` - Run geographic integrity checks
- `npm run data:refresh` - Rebuild + verify boundaries in one command

## Data Pipeline

Boundary files are generated from geoBoundaries ADM0 datasets and processed with mapshaper.

Artifacts:

- `static/data/countries.topo.json` (high quality)
- `static/data/countries.fast.topo.json` (optimized for interaction)
- `static/data/boundaries.build-report.json` (build metadata)

For full pipeline details, see `docs/data-pipeline.md`.

## Deployment (GitHub Pages)

This repository includes a GitHub Actions workflow at `.github/workflows/deploy-pages.yml`.

The workflow:

1. Installs dependencies
2. Runs `npm run check`
3. Builds the site with `npm run build`
4. Publishes the `build/` directory to GitHub Pages

Production URL: https://luissevillano.net/inset-map-creator

## Localization

- English (default): `https://luissevillano.net/inset-map-creator/`
- Spanish: `https://luissevillano.net/inset-map-creator/es`
