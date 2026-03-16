# Data Pipeline (geoBoundaries + mapshaper + TopoJSON)

This project does not hand-edit borders. Country boundaries are generated through a repeatable pipeline.

## 1) Data source

- `gbOpen` ADM0 is used as the global baseline.
- `gbHumanitarian` ADM0 is used for editorial overrides.

Endpoints:

- `https://www.geoboundaries.org/api/current/gbOpen/ALL/ADM0/`
- `https://www.geoboundaries.org/api/current/gbHumanitarian/ALL/ADM0/`

Merge rules:

1. Start from `gbOpen`.
2. Replace `MAR` with geometry from `gbHumanitarian`.
3. Add ISO codes that are missing in `gbOpen` but present in humanitarian data (current expected set includes `ESH`, `PRI`, `SXM`).

## 2) Build command

Run:

```sh
npm run data:build
```

Under the hood, the script runs these `mapshaper` commands (also recorded in `boundaries.build-report.json`):

```sh
mapshaper .tmp/countries.merged.geojson -clean -snap -simplify weighted 4% keep-shapes -o format=topojson quantization=1e5 force static/data/countries.topo.json

mapshaper .tmp/countries.merged.geojson -clean -snap -simplify weighted 1.2% keep-shapes -filter-islands min-area=250km2 -o format=topojson quantization=1e5 force static/data/countries.fast.topo.json
```

## 3) Geographic verification

Run:

```sh
npm run data:verify
```

Automated checks:

- Ensure `MAR`, `ESH`, `PRI`, and `SXM` are present.
- Ensure `MAR` does not absorb `ESH` by running `geoContains` on the `ESH` centroid.

## 4) Output artifacts

- `static/data/countries.topo.json` (high quality)
- `static/data/countries.fast.topo.json` (optimized for interaction)
- `static/data/boundaries.build-report.json` (full build log)

## 5) Full refresh

```sh
npm run data:refresh
```

---

## Version en castellano

Este proyecto no genera fronteras "a mano". Todo sale de un pipeline reproducible.

### 1) Fuente de datos

- `gbOpen` ADM0 como base global.
- `gbHumanitarian` ADM0 para overrides editoriales.

Endpoints:

- `https://www.geoboundaries.org/api/current/gbOpen/ALL/ADM0/`
- `https://www.geoboundaries.org/api/current/gbHumanitarian/ALL/ADM0/`

Reglas de merge:

1. Empezar con `gbOpen`.
2. Reemplazar `MAR` con la geometria de `gbHumanitarian`.
3. Agregar ISO que no esten en `gbOpen` pero si en humanitario (el set esperado incluye `ESH`, `PRI`, `SXM`).

### 2) Comando de build

Script oficial:

```sh
npm run data:build
```

Internamente ejecuta estos comandos de `mapshaper` (tambien quedan registrados en `boundaries.build-report.json`):

```sh
mapshaper .tmp/countries.merged.geojson -clean -snap -simplify weighted 4% keep-shapes -o format=topojson quantization=1e5 force static/data/countries.topo.json

mapshaper .tmp/countries.merged.geojson -clean -snap -simplify weighted 1.2% keep-shapes -filter-islands min-area=250km2 -o format=topojson quantization=1e5 force static/data/countries.fast.topo.json
```

### 3) Verificacion cartografica

```sh
npm run data:verify
```

Chequeos automaticos:

- Presencia de `MAR`, `ESH`, `PRI`, `SXM`.
- Verificacion de que `MAR` no absorbe `ESH` usando `geoContains` sobre el centroide de `ESH`.

### 4) Artefactos finales

- `static/data/countries.topo.json` (calidad alta)
- `static/data/countries.fast.topo.json` (interaccion)
- `static/data/boundaries.build-report.json` (bitacora completa)

### 5) Regeneracion completa

```sh
npm run data:refresh
```
