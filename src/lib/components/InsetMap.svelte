<script>
	import { onMount } from 'svelte';
	import { geoConicConformal, geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
	import { feature as topojsonFeature } from 'topojson-client';
	import { clampLatitude, normalizeLongitude, viewportToFeatures } from '$lib/utils/geo';

	let { viewport, settings, focusBounds = null, compact = false, locale = 'en' } = $props();
	const isSpanish = $derived(locale === 'es');
	const t = (enText, esText) => (isSpanish ? esText : enText);

	let countries = $state(null);
	let loadError = $state('');
	let canvasElement;

	const PREVIEW_GLOBE_PRECISION = 1.05;
	const PREVIEW_REGION_PRECISION = 0.6;
	const EXPORT_GLOBE_PRECISION = 1.55;
	const EXPORT_REGION_PRECISION = 0.72;
	const DEFAULT_EXPORT_SCALE = 0.6;

	onMount(() => {
		let isMounted = true;

		function getDataUrlCandidates(fileName) {
			const candidates = new Set();
			candidates.add(`./data/${fileName}`);
			candidates.add(`/data/${fileName}`);

			if (typeof window !== 'undefined') {
				const cleanPath = (window.location.pathname || '').replace(/\/+$/, '');
				if (cleanPath && cleanPath !== '/index.html') {
					candidates.add(`${cleanPath}/data/${fileName}`);
				}

				if (cleanPath.endsWith('/index.html')) {
					const rootPath = cleanPath.slice(0, -'/index.html'.length);
					if (rootPath) {
						candidates.add(`${rootPath}/data/${fileName}`);
					}
				}
			}

			return [...candidates];
		}

		async function loadBoundaries() {
			try {
				let response = null;
				for (const candidate of getDataUrlCandidates('countries.fast.topo.json')) {
					const nextResponse = await fetch(candidate);
					if (!nextResponse.ok) continue;
					response = nextResponse;
					break;
				}

				if (!response) {
					throw new Error(
						t(
							'Could not read countries.fast.topo.json (404)',
							'No se pudo leer countries.fast.topo.json (404)'
						)
					);
				}

				const topology = await response.json();
				const objectName = Object.keys(topology.objects ?? {})[0];
				if (!objectName) throw new Error(t('TopoJSON without objects', 'TopoJSON sin objetos'));

				if (!isMounted) return;
				countries = topojsonFeature(topology, topology.objects[objectName]);
			} catch (error) {
				if (!isMounted) return;
				loadError =
					error instanceof Error
						? error.message
						: t('Error loading boundaries', 'Error cargando fronteras');
			}
		}

		void loadBoundaries();

		return () => {
			isMounted = false;
		};
	});

	const isGlobe = $derived(settings.mode === 'globe');
	const width = $derived(isGlobe ? (compact ? 170 : 200) : compact ? 170 : 200);
	const height = $derived(isGlobe ? (compact ? 170 : 200) : compact ? 126 : 142);

	const center = $derived.by(() => {
		const nextCenter = viewport?.center;
		if (!nextCenter) return [0, 0];
		return [normalizeLongitude(nextCenter[0]), clampLatitude(nextCenter[1])];
	});

	const graticuleGeometry = $derived(geoGraticule().step([20, 20])());

	const projection = $derived.by(() =>
		buildProjection({
			isGlobe,
			width,
			height,
			center,
			regionZoom: settings.regionZoom,
			precision: isGlobe ? PREVIEW_GLOBE_PRECISION : PREVIEW_REGION_PRECISION
		})
	);

	const pathGenerator = $derived(projection ? geoPath(projection) : null);
	const spherePath = $derived(pathGenerator ? pathGenerator({ type: 'Sphere' }) : '');
	const graticulePath = $derived(pathGenerator ? pathGenerator(graticuleGeometry) : '');
	const countryPaths = $derived.by(() => {
		if (!pathGenerator || !countries) return [];
		return countries.features.map((feature) => pathGenerator(feature)).filter(Boolean);
	});

	const activeBounds = $derived(focusBounds ?? viewport?.bounds ?? null);
	const viewportFeatures = $derived(activeBounds ? viewportToFeatures(activeBounds, 10) : []);
	const bboxPaths = $derived.by(() => {
		if (!pathGenerator) return [];
		return viewportFeatures.map((feature) => pathGenerator(feature)).filter(Boolean);
	});

	const globeRadius = $derived(Math.min(width, height) / 2 - 10);

	const exportProjection = $derived.by(() =>
		buildProjection({
			isGlobe,
			width,
			height,
			center,
			regionZoom: settings.regionZoom,
			precision: isGlobe ? EXPORT_GLOBE_PRECISION : EXPORT_REGION_PRECISION
		})
	);

	const exportPathGenerator = $derived(exportProjection ? geoPath(exportProjection) : null);
	const exportSpherePath = $derived(
		exportPathGenerator ? exportPathGenerator({ type: 'Sphere' }) : ''
	);
	const exportGraticulePath = $derived(
		exportPathGenerator ? exportPathGenerator(graticuleGeometry) : ''
	);
	const exportCountryPaths = $derived.by(() => {
		if (!exportPathGenerator || !countries) return [];
		return countries.features.map((feature) => exportPathGenerator(feature)).filter(Boolean);
	});
	const exportViewportFeatures = $derived(activeBounds ? viewportToFeatures(activeBounds, 8) : []);
	const exportBboxPaths = $derived.by(() => {
		if (!exportPathGenerator) return [];
		return exportViewportFeatures.map((feature) => exportPathGenerator(feature)).filter(Boolean);
	});

	function buildProjection({ isGlobe, width, height, center, regionZoom, precision }) {
		const [centerLng, centerLat] = center;

		if (isGlobe) {
			return geoOrthographic()
				.translate([width / 2, height / 2])
				.scale(Math.min(width, height) / 2 - 12)
				.rotate([-centerLng, -centerLat])
				.clipAngle(90)
				.precision(precision);
		}

		const safeLat = clampLatitude(centerLat);
		const zoom = Number.isFinite(regionZoom) ? regionZoom : 2;
		const baseScale = Math.min(width, height) / (2 * Math.PI);
		const parallelOffset = Math.max(7, 22 - zoom * 1.9);
		const southParallel = clampLatitude(safeLat - parallelOffset);
		const northParallel = clampLatitude(safeLat + parallelOffset);

		const projection = geoConicConformal()
			.rotate([-centerLng, 0])
			.center([0, safeLat])
			.parallels([southParallel, northParallel])
			.translate([width / 2, height / 2])
			.scale(baseScale * Math.pow(2, zoom) * 2.4)
			.clipExtent([
				[0, 0],
				[width, height]
			])
			.precision(precision);

		const projectedCenter = projection([centerLng, safeLat]);
		if (projectedCenter) {
			projection.translate([
				projection.translate()[0] + (width / 2 - projectedCenter[0]),
				projection.translate()[1] + (height / 2 - projectedCenter[1])
			]);
		}

		return projection;
	}

	function drawInsetPreview() {
		if (!canvasElement || !pathGenerator) return;

		const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
		const targetWidth = Math.max(1, Math.round(width * dpr));
		const targetHeight = Math.max(1, Math.round(height * dpr));

		if (canvasElement.width !== targetWidth || canvasElement.height !== targetHeight) {
			canvasElement.width = targetWidth;
			canvasElement.height = targetHeight;
		}

		const context = canvasElement.getContext('2d');
		if (!context) return;

		context.setTransform(dpr, 0, 0, dpr, 0, 0);
		context.clearRect(0, 0, width, height);

		if (isGlobe) {
			const sphere = new Path2D(spherePath || '');

			context.fillStyle = settings.seaColor;
			context.fill(sphere);

			context.save();
			context.clip(sphere);

			if (settings.showGraticule && graticulePath) {
				context.strokeStyle = settings.graticuleColor;
				context.lineWidth = 0.8;
				context.globalAlpha = 0.95;
				context.stroke(new Path2D(graticulePath));
				context.globalAlpha = 1;
			}

			for (const countryPath of countryPaths) {
				const path = new Path2D(countryPath);
				context.fillStyle = settings.landColor;
				context.fill(path);
				context.strokeStyle = settings.countryStrokeColor;
				context.lineWidth = 0.7;
				context.lineJoin = 'round';
				context.stroke(path);
			}

			for (const bboxPath of bboxPaths) {
				context.strokeStyle = settings.bboxColor;
				context.lineWidth = 2.4;
				context.lineJoin = 'round';
				context.stroke(new Path2D(bboxPath));
			}

			context.restore();

			context.strokeStyle = 'rgba(18, 33, 47, 0.58)';
			context.lineWidth = 1.6;
			context.stroke(sphere);
			return;
		}

		context.fillStyle = settings.seaColor;
		context.fillRect(0, 0, width, height);

		if (settings.showGraticule && graticulePath) {
			context.strokeStyle = settings.graticuleColor;
			context.lineWidth = 0.75;
			context.globalAlpha = 0.9;
			context.stroke(new Path2D(graticulePath));
			context.globalAlpha = 1;
		}

		for (const countryPath of countryPaths) {
			const path = new Path2D(countryPath);
			context.fillStyle = settings.landColor;
			context.fill(path);
			context.strokeStyle = settings.countryStrokeColor;
			context.lineWidth = 0.75;
			context.lineJoin = 'round';
			context.stroke(path);
		}

		for (const bboxPath of bboxPaths) {
			context.strokeStyle = settings.bboxColor;
			context.lineWidth = 2.5;
			context.lineJoin = 'round';
			context.stroke(new Path2D(bboxPath));
		}

		context.strokeStyle = 'rgba(18, 33, 47, 0.68)';
		context.lineWidth = 1.5;
		context.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
	}

	$effect(() => {
		canvasElement;
		width;
		height;
		isGlobe;
		settings.seaColor;
		settings.landColor;
		settings.countryStrokeColor;
		settings.bboxColor;
		settings.graticuleColor;
		settings.showGraticule;
		spherePath;
		graticulePath;
		countryPaths;
		bboxPaths;
		drawInsetPreview();
	});

	function appendPathNode(parent, d, attributes = {}) {
		if (!d) return;

		const node = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		node.setAttribute('d', d);
		for (const [key, value] of Object.entries(attributes)) {
			node.setAttribute(key, String(value));
		}
		parent.appendChild(node);
	}

	function createExportSvgElement(scale = DEFAULT_EXPORT_SCALE) {
		if (!exportPathGenerator) return null;

		const safeScale = Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_EXPORT_SCALE;
		const exportWidth = Number((width * safeScale).toFixed(2));
		const exportHeight = Number((height * safeScale).toFixed(2));
		const ns = 'http://www.w3.org/2000/svg';

		const svg = document.createElementNS(ns, 'svg');
		svg.setAttribute('xmlns', ns);
		svg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
		svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
		svg.setAttribute('width', String(exportWidth));
		svg.setAttribute('height', String(exportHeight));
		svg.setAttribute('role', 'img');
		svg.setAttribute('aria-label', 'Inset map export');

		if (isGlobe) {
			const clipId = `globe-clip-export-${Math.random().toString(36).slice(2, 8)}`;

			const defs = document.createElementNS(ns, 'defs');
			const clipPath = document.createElementNS(ns, 'clipPath');
			clipPath.setAttribute('id', clipId);
			const circle = document.createElementNS(ns, 'circle');
			circle.setAttribute('cx', String(width / 2));
			circle.setAttribute('cy', String(height / 2));
			circle.setAttribute('r', String(globeRadius));
			clipPath.appendChild(circle);
			defs.appendChild(clipPath);
			svg.appendChild(defs);

			const group = document.createElementNS(ns, 'g');
			group.setAttribute('clip-path', `url(#${clipId})`);
			svg.appendChild(group);

			appendPathNode(group, exportSpherePath, {
				fill: settings.seaColor,
				stroke: 'none'
			});

			if (settings.showGraticule) {
				appendPathNode(group, exportGraticulePath, {
					fill: 'none',
					stroke: settings.graticuleColor,
					'stroke-width': 0.5,
					opacity: 0.95
				});
			}

			for (const countryPath of exportCountryPaths) {
				appendPathNode(group, countryPath, {
					fill: settings.landColor,
					stroke: settings.countryStrokeColor,
					'stroke-width': 0.5,
					'stroke-linejoin': 'round'
				});
			}

			for (const bboxPath of exportBboxPaths) {
				appendPathNode(group, bboxPath, {
					fill: 'none',
					stroke: settings.bboxColor,
					'stroke-width': 2.5,
					'stroke-linejoin': 'round'
				});
			}

			const outline = document.createElementNS(ns, 'circle');
			outline.setAttribute('cx', String(width / 2));
			outline.setAttribute('cy', String(height / 2));
			outline.setAttribute('r', String(globeRadius));
			outline.setAttribute('fill', 'none');
			outline.setAttribute('stroke', 'rgba(18, 33, 47, 0.58)');
			outline.setAttribute('stroke-width', '1.6');
			svg.appendChild(outline);

			return svg;
		}

		const seaRect = document.createElementNS(ns, 'rect');
		seaRect.setAttribute('x', '0');
		seaRect.setAttribute('y', '0');
		seaRect.setAttribute('width', String(width));
		seaRect.setAttribute('height', String(height));
		seaRect.setAttribute('fill', settings.seaColor);
		svg.appendChild(seaRect);

		if (settings.showGraticule) {
			appendPathNode(svg, exportGraticulePath, {
				fill: 'none',
				stroke: settings.graticuleColor,
				'stroke-width': 0.5,
				opacity: 0.9
			});
		}

		for (const countryPath of exportCountryPaths) {
			appendPathNode(svg, countryPath, {
				fill: settings.landColor,
				stroke: settings.countryStrokeColor,
				'stroke-width': 0.5,
				'stroke-linejoin': 'round'
			});
		}

		for (const bboxPath of exportBboxPaths) {
			appendPathNode(svg, bboxPath, {
				fill: 'none',
				stroke: settings.bboxColor,
				'stroke-width': 2.5,
				'stroke-linejoin': 'round'
			});
		}

		const border = document.createElementNS(ns, 'rect');
		border.setAttribute('x', '0.75');
		border.setAttribute('y', '0.75');
		border.setAttribute('width', String(width - 1.5));
		border.setAttribute('height', String(height - 1.5));
		border.setAttribute('fill', 'none');
		border.setAttribute('stroke', 'rgba(18, 33, 47, 0.68)');
		border.setAttribute('stroke-width', '1.5');
		svg.appendChild(border);

		return svg;
	}

	export function getSvgElement(options = {}) {
		return createExportSvgElement(Number(options?.scale));
	}
</script>

<section class="inset-frame" class:is-globe={isGlobe}>
	<canvas
		bind:this={canvasElement}
		class="inset-canvas"
		{width}
		{height}
		aria-label={t('Inset map preview', 'Vista previa del inset map')}
	></canvas>

	{#if loadError}
		<p class="status error">{loadError}</p>
	{:else if !countries}
		<p class="status">{t('Loading boundaries...', 'Cargando fronteras...')}</p>
	{/if}
</section>

<style>
	.inset-frame {
		display: grid;
		gap: 8px;
		justify-items: stretch;
		width: 100%;
	}

	.inset-canvas {
		display: block;
		width: 100%;
		max-inline-size: none;
		height: auto;
		filter: drop-shadow(0 8px 14px rgba(30, 41, 59, 0.14));
	}

	.status {
		margin: 0;
		font-size: 0.73rem;
		color: var(--ink-soft);
	}

	.status.error {
		color: #9f2d2a;
	}
</style>
