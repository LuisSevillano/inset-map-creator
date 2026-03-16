<script>
	import { onDestroy, onMount, tick } from 'svelte';
	import { base } from '$app/paths';
	import MainMap from '$lib/components/MainMap.svelte';
	import InsetMap from '$lib/components/InsetMap.svelte';
	import InsetControls from '$lib/components/InsetControls.svelte';
	import ProjectAreaControls from '$lib/components/ProjectAreaControls.svelte';
	import { downloadSvg } from '$lib/utils/svgExport';

	let { locale = 'en' } = $props();

	let insetRef;
	let mainMapRef;
	let exportStatus = $state('');
	let statusTimer = null;
	let drawMode = $state(false);
	let projectBounds = $state(null);
	let projectBoundsSource = $state('none');
	let previewCollapsed = $state(false);
	let isMobileLayout = $state(false);
	let insetPanelOpen = $state(true);
	let projectPanelOpen = $state(true);
	const MOBILE_BREAKPOINT = 760;
	const EXPORT_SCALE = 0.6;
	const isSpanish = $derived(locale === 'es');
	const t = (enText, esText) => (isSpanish ? esText : enText);
	const enHref = `${base || ''}/`;
	const esHref = `${base || ''}/es`;

	let viewport = $state({
		center: [36.5, 33.5],
		zoom: 4,
		bearing: 0,
		pitch: 0,
		bounds: {
			west: 20,
			south: 26,
			east: 53,
			north: 41
		}
	});

	let settings = $state({
		mode: 'globe',
		regionZoom: 2.8,
		seaColor: '#C4D8DD',
		landColor: '#ffffff',
		countryStrokeColor: '#5a6b7a',
		bboxColor: '#ff4141',
		showGraticule: true,
		graticuleColor: '#9db4c8'
	});

	function handleViewportChange(nextViewport) {
		viewport = nextViewport;
	}

	function getBoundsLongitudeSpan(bounds) {
		if (!bounds) return 0;
		const directSpan = Math.abs(Number(bounds.east) - Number(bounds.west));
		if (!Number.isFinite(directSpan)) return 0;

		const wrapped = ((directSpan % 360) + 360) % 360;
		if (wrapped === 0) return directSpan;
		return Math.min(wrapped, 360 - wrapped);
	}

	function getAutoRegionZoom(bounds) {
		if (!bounds) return 2;

		const lonSpan = Math.max(0.01, getBoundsLongitudeSpan(bounds));
		const latSpan = Math.max(0.01, Math.abs(Number(bounds.north) - Number(bounds.south)));
		const effectiveSpan = Math.max(lonSpan, latSpan * 1.35);
		const zoom = Math.log2(120 / effectiveSpan);

		if (!Number.isFinite(zoom)) return 2;
		return Math.max(0, Math.min(8, zoom));
	}

	function handleSettingChange(key, value) {
		if (key === 'mode' && value === 'region') {
			const bounds = projectBounds ?? viewport?.bounds ?? null;
			settings = {
				...settings,
				mode: value,
				regionZoom: getAutoRegionZoom(bounds)
			};
			return;
		}

		settings = {
			...settings,
			[key]: value
		};
	}

	function applyProjectBounds(nextBounds, shouldFit = false) {
		projectBounds = nextBounds;
		if (shouldFit) {
			mainMapRef?.fitToBounds(nextBounds);
		}
	}

	function handleProjectBoundsChange(nextBounds) {
		projectBoundsSource = 'file';
		applyProjectBounds(nextBounds, true);
	}

	function handleDrawBounds(nextBounds) {
		drawMode = false;
		if (!nextBounds) return;
		projectBoundsSource = 'draw';
		applyProjectBounds(nextBounds);
	}

	function handleDrawModeChange(nextDrawMode) {
		drawMode = nextDrawMode;
	}

	function handleCenterCoordinates(center) {
		if (!center) return;
		if (!Number.isFinite(center.lat) || !Number.isFinite(center.lng)) return;
		if (Math.abs(center.lat) > 90 || Math.abs(center.lng) > 180) return;
		mainMapRef?.centerOnCoordinates(center);
	}

	function handleClearProjectBounds() {
		projectBoundsSource = 'none';
		projectBounds = null;
	}

	async function handleDownload() {
		if (statusTimer) clearTimeout(statusTimer);
		exportStatus = t('Preparing SVG...', 'Preparando SVG...');
		await tick();

		const svg = insetRef?.getSvgElement?.({ scale: EXPORT_SCALE });
		if (!svg) {
			exportStatus = t('Unable to prepare SVG', 'No se pudo preparar SVG');
			if (statusTimer) clearTimeout(statusTimer);
			statusTimer = setTimeout(() => {
				exportStatus = '';
			}, 1800);
			return;
		}

		const timestamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-');
		downloadSvg(svg, `inset-${settings.mode}-${timestamp}.svg`);

		exportStatus = t('SVG downloaded', 'SVG descargado');
		if (statusTimer) clearTimeout(statusTimer);
		statusTimer = setTimeout(() => {
			exportStatus = '';
		}, 1800);
	}

	onDestroy(() => {
		if (statusTimer) clearTimeout(statusTimer);
	});

	onMount(() => {
		const mediaQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT}px)`);

		const syncLayout = (matches) => {
			isMobileLayout = matches;
			previewCollapsed = false;
			insetPanelOpen = !matches;
			projectPanelOpen = !matches;
		};

		syncLayout(mediaQuery.matches);

		const handleMediaChange = (event) => {
			syncLayout(event.matches);
		};

		if (mediaQuery.addEventListener) {
			mediaQuery.addEventListener('change', handleMediaChange);
		} else {
			mediaQuery.addListener(handleMediaChange);
		}

		return () => {
			if (mediaQuery.removeEventListener) {
				mediaQuery.removeEventListener('change', handleMediaChange);
			} else {
				mediaQuery.removeListener(handleMediaChange);
			}
		};
	});

	const centerText = $derived(
		`${viewport.center[1].toFixed(3)}°, ${viewport.center[0].toFixed(3)}°`
	);
</script>

<main class="workspace">
	<MainMap
		bind:this={mainMapRef}
		initialCenter={viewport.center}
		initialZoom={viewport.zoom}
		onViewportChange={handleViewportChange}
		focusBounds={projectBounds}
		{drawMode}
		onDrawBounds={handleDrawBounds}
	/>

	<aside
		class="floating controls-zone sidebar"
		aria-label={t('Control sidebar', 'Panel lateral de controles')}
	>
		<nav class="language-switch" aria-label={t('Language selector', 'Selector de idioma')}>
			<a href={enHref} class:active={!isSpanish}>EN</a>
			<a href={esHref} class:active={isSpanish}>ES</a>
		</nav>
		<details class="sidebar-section" bind:open={insetPanelOpen}>
			<summary>
				<span class="summary-main">
					<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="summary-icon">
						<path
							d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 0c2.8 2.2 4.2 5.5 4.2 10S14.8 19.8 12 22m0-20c-2.8 2.2-4.2 5.5-4.2 10S9.2 19.8 12 22M2 12h20M4.6 7.2h14.8M4.6 16.8h14.8"
							fill="none"
							stroke="currentColor"
							stroke-width="1.7"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					<span>{t('Inset map creator', 'Generador de inset maps')}</span>
				</span>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="summary-chevron"
					aria-hidden="true"
					focusable="false"
				>
					<path d="m6 9 6 6 6-6"></path>
				</svg>
			</summary>
			<div class="sidebar-content">
				<InsetControls {settings} onChange={handleSettingChange} {locale} />
			</div>
		</details>
		<div class="separator"></div>
		<details class="sidebar-section" bind:open={projectPanelOpen}>
			<summary>
				<span class="summary-main">
					<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="summary-icon">
						<path
							d="M3 5.7 8.8 3l6.2 2.5L21 3v15.3L15 21l-6.2-2.5L3 21V5.7Zm5.8-2.7v15.5m6.2-13v15.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.8"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					<span>{t('Project', 'Proyecto')}</span>
				</span>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					class="summary-chevron"
					aria-hidden="true"
					focusable="false"
				>
					<path d="m6 9 6 6 6-6"></path>
				</svg>
			</summary>
			<div class="sidebar-content">
				<ProjectAreaControls
					{locale}
					{drawMode}
					boundsSource={projectBoundsSource}
					currentCenter={viewport.center}
					onToggleDrawMode={handleDrawModeChange}
					onBoundsChange={handleProjectBoundsChange}
					onCenterCoordinates={handleCenterCoordinates}
					onClearBounds={handleClearProjectBounds}
				/>
			</div>
		</details>
	</aside>

	<div class="floating preview-wrap">
		<button
			type="button"
			class="preview-toggle"
			onclick={() => {
				previewCollapsed = !previewCollapsed;
			}}
			aria-label={previewCollapsed
				? t('Show context panel', 'Mostrar panel de contexto')
				: t('Hide context panel', 'Ocultar panel de contexto')}
		>
			{previewCollapsed ? '<' : '>'}
		</button>

		<section class="inset-zone" class:collapsed={previewCollapsed}>
			<header>
				<p class="kicker">{t('Context view', 'Vista de contexto')}</p>
				<p class="subtitle">
					{t('Synchronized inset from the workspace', 'Inset sincronizado del area de trabajo')}
				</p>
			</header>

			<InsetMap
				bind:this={insetRef}
				{locale}
				{viewport}
				{settings}
				focusBounds={projectBounds}
				compact={isMobileLayout}
			/>

			<p class="meta">
				<span>{t('Center:', 'Centro:')}</span>
				<strong>{centerText}</strong>
			</p>

			<div class="actions">
				<button type="button" onclick={handleDownload}>
					<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
						<path
							d="M12 4v9m0 0-3-3m3 3 3-3M5 15.5V19h14v-3.5"
							fill="none"
							stroke="currentColor"
							stroke-width="1.9"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
					<span>{t('Download SVG', 'Descargar SVG')}</span>
				</button>
				<div>
					{#if exportStatus}
						<p>{exportStatus}</p>
					{/if}
				</div>
			</div>
		</section>
	</div>
</main>

<style>
	.workspace {
		position: relative;
		inline-size: 100%;
		block-size: 100dvh;
		overflow: hidden;
	}

	.floating {
		position: absolute;
		z-index: 4;
	}

	.controls-zone {
		top: 8px;
		left: 8px;
		inline-size: min(320px, calc(100vw - 24px));
	}

	.sidebar {
		display: grid;
		gap: 4px;
		padding: 4px 8px;
		border: 1px solid #c8d2dc;
		border-radius: calc(var(--radius) - 2px);
		background: rgba(247, 249, 251, 0.92);
		backdrop-filter: blur(8px);
		box-shadow: 0 10px 24px rgba(30, 41, 59, 0.12);
	}

	.language-switch {
		display: inline-flex;
		justify-self: end;
		gap: 4px;
	}

	.language-switch a {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-inline-size: 34px;
		padding: 5px 8px;
		border-radius: calc(var(--radius) - 2px);
		border: 1px solid rgba(16, 41, 65, 0.18);
		font-size: 0.66rem;
		font-weight: 700;
		letter-spacing: 0.08em;
		text-decoration: none;
		color: #516276;
		background: rgba(255, 255, 255, 0.52);
	}

	.language-switch a.active {
		color: #f7fbff;
		background: var(--accent);
		border-color: var(--accent-strong);
	}

	.sidebar-section {
		margin: 0;
		border: 0;
		padding: 0;
		background: transparent;
	}

	.separator {
		border-top: 1px solid #d1d9e2;
	}

	.sidebar-section summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px;
		padding-left: 0;
		padding-right: 15px;
		cursor: pointer;
		list-style: none;
		font-size: 0.74rem;
		font-weight: 700;
		letter-spacing: 0.16em;
		text-transform: uppercase;
		color: #5f6f81;
		border-radius: calc(var(--radius) - 2px);
	}

	.summary-main {
		display: inline-flex;
		align-items: center;
		gap: 7px;
	}

	.summary-icon {
		inline-size: 15px;
		block-size: 15px;
		color: #2f6b9f;
	}

	.summary-chevron {
		inline-size: 16px;
		block-size: 16px;
		flex-shrink: 0;
		color: #475569;
		transition: transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
	}

	.sidebar-section[open] > summary .summary-chevron {
		transform: rotate(180deg);
	}

	.sidebar-section summary::-webkit-details-marker {
		display: none;
	}

	.sidebar-section summary::marker {
		content: '';
	}

	.sidebar-content {
		padding: 0 0 10px;
	}

	.preview-wrap {
		top: 8px;
		right: 8px;
	}

	.preview-toggle {
		position: absolute;
		left: -24px;
		top: 14px;
		z-index: 5;
		inline-size: 24px;
		block-size: 40px;
		border: 1px solid #c8d2dc;
		border-right: 0;
		border-radius: calc(var(--radius) - 2px) 0 0 calc(var(--radius) - 2px);
		background: rgba(248, 250, 252, 0.9);
		color: #22313f;
		font-size: 0.96rem;
		font-weight: 700;
		cursor: pointer;
	}

	.preview-toggle:hover {
		background: rgba(240, 245, 250, 0.96);
	}

	.inset-zone {
		display: grid;
		gap: 9px;
		justify-items: center;
		width: 260px;
		padding: 14px;
		border: 1px solid #c8d2dc;
		border-radius: calc(var(--radius) - 2px);
		background: rgba(247, 249, 251, 0.92);
		backdrop-filter: blur(8px);
		box-shadow: 0 10px 24px rgba(30, 41, 59, 0.12);
		overflow: hidden;
		transition:
			width 240ms ease,
			padding 240ms ease,
			opacity 180ms ease;
	}

	.inset-zone.collapsed {
		width: 0;
		padding: 0;
		opacity: 0;
		border: 0;
		pointer-events: none;
	}

	header {
		display: grid;
		gap: 4px;
		width: 100%;
	}

	.kicker {
		margin: 0;
		font-size: 0.62rem;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		color: #64748b;
	}

	.subtitle {
		margin: 0;
		font-size: 0.76rem;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: #64748b;
	}

	.meta {
		margin: 0;
		display: inline-flex;
		gap: 5px;
		font-size: 0.76rem;
		color: #64748b;
		width: 100%;
	}

	.meta strong {
		color: #1f2937;
		font-variant-numeric: tabular-nums;
		font-family: 'IBM Plex Mono', 'Consolas', monospace;
	}

	.actions {
		display: grid;
		gap: 6px;
		width: 100%;
	}

	.actions div {
		margin-top: 0;
	}

	.actions button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		width: 100%;
		border: 1px solid #2e5f8b;
		padding: 9px 12px;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		background: linear-gradient(180deg, #356a97 0%, #2e5f8b 100%);
		color: #f7fbff;
		cursor: pointer;
		box-shadow: 0 8px 18px rgba(27, 98, 159, 0.28);
		transition: transform 140ms ease;
		font-size: 0.75rem;
		border-radius: calc(var(--radius) - 2px);
	}

	.actions button svg {
		inline-size: 15px;
		block-size: 15px;
	}

	.actions button:hover {
		transform: translateY(-1px);
	}

	.actions p {
		margin: 0;
		font-size: 0.7rem;
		color: #2e5f8b;
		font-weight: 700;
	}

	@media (max-width: 980px) {
		.controls-zone {
			top: auto;
			left: 10px;
			right: 10px;
			bottom: 10px;
			inline-size: auto;
		}

		.preview-wrap {
			top: 10px;
			right: 10px;
		}

		.inset-zone {
			padding: 10px;
		}
	}

	@media (max-width: 760px) {
		.controls-zone {
			position: fixed;
			max-block-size: min(52vh, 420px);
			overflow: auto;
		}

		.inset-zone {
			width: 220px;
			max-inline-size: calc(100vw - 16px);
			padding: 10px;
		}
	}
</style>
