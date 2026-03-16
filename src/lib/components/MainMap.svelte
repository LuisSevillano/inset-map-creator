<script>
	import { onMount } from 'svelte';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import { viewportToFeatures } from '$lib/utils/geo';

	let {
		initialCenter = [36.5, 33.5],
		initialZoom = 4,
		onViewportChange = () => {},
		focusBounds = null,
		drawMode = false,
		onDrawBounds = () => {}
	} = $props();

	let mapContainer;
	let map = null;
	let mapReady = $state(false);
	let draftBounds = $state(null);
	let drawingStart = null;
	let rafId = null;
	let lastEmitAt = 0;
	let attributionControl = null;
	let attributionCompact = null;
	const throttleMs = 32;
	const bboxSourceId = 'project-bbox-source';
	const bboxFillLayerId = 'project-bbox-fill';
	const bboxLineLayerId = 'project-bbox-line';
	const MOBILE_BREAKPOINT = 760;

	const mapStyle = {
		version: 8,
		sources: {
			osmBase: {
				type: 'raster',
				tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
				tileSize: 256,
				attribution:
					'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
			}
		},
		layers: [
			{
				id: 'osm-base-raster',
				type: 'raster',
				source: 'osmBase'
			}
		]
	};

	function hasVisibleArea(bounds) {
		if (!bounds) return false;
		return (
			Math.abs(Number(bounds.east) - Number(bounds.west)) > 0.0001 &&
			Math.abs(Number(bounds.north) - Number(bounds.south)) > 0.0001
		);
	}

	function buildBoundsFromPoints([lngA, latA], [lngB, latB]) {
		return {
			west: Math.min(lngA, lngB),
			south: Math.min(latA, latB),
			east: Math.max(lngA, lngB),
			north: Math.max(latA, latB)
		};
	}

	function buildFeatureCollection(bounds) {
		return {
			type: 'FeatureCollection',
			features: bounds ? viewportToFeatures(bounds, 1) : []
		};
	}

	function ensureBoundsOverlay() {
		if (!map || !mapReady || map.getSource(bboxSourceId)) return;

		map.addSource(bboxSourceId, {
			type: 'geojson',
			data: buildFeatureCollection(null)
		});

		map.addLayer({
			id: bboxFillLayerId,
			type: 'fill',
			source: bboxSourceId,
			paint: {
				'fill-color': '#ff4141',
				'fill-opacity': 0.08
			}
		});

		map.addLayer({
			id: bboxLineLayerId,
			type: 'line',
			source: bboxSourceId,
			paint: {
				'line-color': '#ff4141',
				'line-width': 2,
				'line-dasharray': [2, 1]
			}
		});
	}

	function updateBoundsOverlay() {
		if (!map || !mapReady) return;
		ensureBoundsOverlay();

		const source = map.getSource(bboxSourceId);
		if (!source) return;

		const activeBounds = draftBounds ?? focusBounds;
		source.setData(buildFeatureCollection(activeBounds));
	}

	function startDrawing(event) {
		if (!drawMode || !map) return;
		if (event.originalEvent?.button !== 0) return;

		event.preventDefault();
		const start = event.lngLat.wrap();
		drawingStart = [start.lng, start.lat];
		draftBounds = buildBoundsFromPoints(drawingStart, drawingStart);

		if (map.dragPan.isEnabled()) {
			map.dragPan.disable();
		}
	}

	function moveDrawing(event) {
		if (!drawingStart) return;
		const current = event.lngLat.wrap();
		draftBounds = buildBoundsFromPoints(drawingStart, [current.lng, current.lat]);
	}

	function stopDrawing(event = null) {
		if (!drawingStart) return;

		let finalBounds = draftBounds;
		if (event?.lngLat) {
			const current = event.lngLat.wrap();
			finalBounds = buildBoundsFromPoints(drawingStart, [current.lng, current.lat]);
		}

		drawingStart = null;
		draftBounds = null;

		if (map && !map.dragPan.isEnabled()) {
			map.dragPan.enable();
		}

		onDrawBounds(hasVisibleArea(finalBounds) ? finalBounds : null);
	}

	function cancelDrawing() {
		drawingStart = null;
		draftBounds = null;
		if (map && !map.dragPan.isEnabled()) {
			map.dragPan.enable();
		}
	}

	function emitViewport() {
		if (!map) return;
		lastEmitAt = performance.now();

		const center = map.getCenter();
		const bounds = map.getBounds();

		onViewportChange({
			center: [center.lng, center.lat],
			zoom: map.getZoom(),
			bearing: map.getBearing(),
			pitch: map.getPitch(),
			bounds: {
				west: bounds.getWest(),
				south: bounds.getSouth(),
				east: bounds.getEast(),
				north: bounds.getNorth()
			}
		});
	}

	function requestViewport() {
		if (rafId !== null) return;
		rafId = requestAnimationFrame(() => {
			rafId = null;
			const now = performance.now();
			if (now - lastEmitAt < throttleMs) return;
			lastEmitAt = now;
			emitViewport();
		});
	}

	function syncAttributionControl(maplibregl, compact) {
		if (!map) return;

		if (attributionControl && attributionCompact === compact) return;

		if (attributionControl) {
			map.removeControl(attributionControl);
		}

		attributionControl = new maplibregl.AttributionControl({ compact });
		map.addControl(attributionControl, 'bottom-right');
		attributionCompact = compact;
	}

	onMount(async () => {
		const { default: maplibregl } = await import('maplibre-gl');
		const mobileQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);

		map = new maplibregl.Map({
			container: mapContainer,
			style: mapStyle,
			center: initialCenter,
			zoom: initialZoom,
			minZoom: 1.25,
			maxZoom: 17,
			maxPitch: 0,
			renderWorldCopies: true,
			attributionControl: false
		});

		map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
		syncAttributionControl(maplibregl, mobileQuery.matches);

		const onMobileChange = (event) => {
			syncAttributionControl(maplibregl, event.matches);
		};

		if (mobileQuery.addEventListener) {
			mobileQuery.addEventListener('change', onMobileChange);
		} else {
			mobileQuery.addListener(onMobileChange);
		}

		map.on('load', () => {
			mapReady = true;
			ensureBoundsOverlay();
			updateBoundsOverlay();
			emitViewport();
		});
		map.on('move', requestViewport);
		map.on('zoom', requestViewport);
		map.on('moveend', emitViewport);
		map.on('resize', emitViewport);
		map.on('mousedown', startDrawing);
		map.on('mousemove', moveDrawing);
		map.on('mouseup', stopDrawing);

		const onWindowMouseUp = () => stopDrawing();
		window.addEventListener('mouseup', onWindowMouseUp);

		return () => {
			if (mobileQuery.removeEventListener) {
				mobileQuery.removeEventListener('change', onMobileChange);
			} else {
				mobileQuery.removeListener(onMobileChange);
			}
			window.removeEventListener('mouseup', onWindowMouseUp);
			cancelDrawing();
			if (rafId !== null) cancelAnimationFrame(rafId);
			if (map) map.remove();
		};
	});

	$effect(() => {
		if (!mapContainer) return;
		mapContainer.style.cursor = drawMode ? 'crosshair' : '';
		if (!drawMode) cancelDrawing();
	});

	$effect(() => {
		if (!mapReady) return;
		draftBounds;
		focusBounds;
		updateBoundsOverlay();
	});

	export function fitToBounds(bounds) {
		if (!map || !hasVisibleArea(bounds)) return;

		const east = bounds.east < bounds.west ? bounds.east + 360 : bounds.east;
		map.fitBounds(
			[
				[bounds.west, bounds.south],
				[east, bounds.north]
			],
			{
				padding: 58,
				duration: 760
			}
		);
	}

	export function centerOnCoordinates(center) {
		if (!map || !center) return;
		map.flyTo({
			center: [center.lng, center.lat],
			duration: 640
		});
	}
</script>

<div class="map-shell" class:draw-mode={drawMode}>
	<div class="map-canvas" bind:this={mapContainer}></div>
	<div class="map-center-cross" aria-hidden="true"></div>
</div>

<style>
	.map-shell,
	.map-canvas {
		position: absolute;
		inset: 0;
	}

	.map-shell {
		overflow: hidden;
	}

	.map-shell.draw-mode::before {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		border: 2px dashed rgba(255, 65, 65, 0.26);
		z-index: 3;
	}

	.map-center-cross {
		position: absolute;
		left: 50%;
		top: 50%;
		inline-size: 18px;
		block-size: 18px;
		transform: translate(-50%, -50%);
		border: 1px solid rgba(27, 45, 65, 0.24);
		border-radius: 50%;
		pointer-events: none;
		z-index: 4;
	}

	.map-center-cross::before,
	.map-center-cross::after {
		content: '';
		position: absolute;
		background: rgba(27, 45, 65, 0.52);
	}

	.map-center-cross::before {
		left: calc(50% - 0.75px);
		top: 2px;
		inline-size: 1.5px;
		block-size: 12px;
	}

	.map-center-cross::after {
		left: 2px;
		top: calc(50% - 0.75px);
		inline-size: 12px;
		block-size: 1.5px;
	}

	.map-shell :global(.maplibregl-ctrl-top-left) {
		margin-left: 12px;
		margin-top: 12px;
	}

	.map-shell :global(.maplibregl-ctrl-bottom-right) {
		margin-right: 12px;
		margin-bottom: 12px;
	}

	.map-shell :global(.maplibregl-ctrl-group) {
		border: 1px solid rgba(30, 41, 59, 0.22);
		border-radius: calc(var(--radius) - 2px);
		overflow: hidden;
		box-shadow: 0 8px 16px rgba(30, 41, 59, 0.18);
	}
</style>
