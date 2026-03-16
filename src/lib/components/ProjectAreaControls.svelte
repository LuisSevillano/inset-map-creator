<script>
	import { clampLatitude, extractBoundsFromGeoJsonText, normalizeLongitude } from '$lib/utils/geo';

	let {
		locale = 'en',
		drawMode = false,
		boundsSource = 'none',
		currentCenter = [40.4168, -3.7038],
		onToggleDrawMode = () => {},
		onBoundsChange = () => {},
		onCenterCoordinates = () => {},
		onClearBounds = () => {}
	} = $props();
	const isSpanish = $derived(locale === 'es');
	const t = (enText, esText) => (isSpanish ? esText : enText);

	let fileInput;
	let dropActive = $state(false);
	let statusMessage = $state('');
	let statusError = $state('');
	let centerLat = $state('');
	let centerLng = $state('');
	let helpOpen = $state(false);

	const latPlaceholder = $derived.by(() => {
		const lat = Number(currentCenter?.[1]);
		if (!Number.isFinite(lat)) return '40.4168';
		return clampLatitude(lat).toFixed(4);
	});

	const lngPlaceholder = $derived.by(() => {
		const lng = Number(currentCenter?.[0]);
		if (!Number.isFinite(lng)) return '-3.7038';
		return normalizeLongitude(lng).toFixed(4);
	});

	function setStatus(message) {
		statusMessage = message;
		statusError = '';
	}

	function setStatusError(message) {
		statusError = message;
		statusMessage = '';
	}

	function describeBounds(bounds) {
		return `${bounds.south.toFixed(3)}, ${bounds.west.toFixed(3)} -> ${bounds.north.toFixed(3)}, ${bounds.east.toFixed(3)}`;
	}

	async function handleGeoJsonFile(file) {
		if (!file) return;

		try {
			const rawText = await file.text();
			const bounds = extractBoundsFromGeoJsonText(rawText);
			onBoundsChange(bounds);
			setStatus(`${t('BBox loaded', 'BBox cargado')}: ${describeBounds(bounds)}`);
		} catch (error) {
			setStatusError(
				error instanceof Error
					? error.message
					: t('Could not read the GeoJSON file', 'No se pudo leer el GeoJSON')
			);
		}
	}

	function handleDragOver(event) {
		event.preventDefault();
		dropActive = true;
		if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
	}

	function handleDragLeave() {
		dropActive = false;
	}

	function handleDrop(event) {
		event.preventDefault();
		dropActive = false;
		const file = event.dataTransfer?.files?.[0];
		void handleGeoJsonFile(file);
	}

	function handleFileInputChange(event) {
		const file = event.currentTarget.files?.[0];
		void handleGeoJsonFile(file);
		event.currentTarget.value = '';
	}

	function toggleDrawMode() {
		onToggleDrawMode(!drawMode);
	}

	function parseCoordinateInput(value) {
		if (typeof value !== 'string') return null;
		const normalized = value.trim().replace(',', '.');
		if (!normalized) return null;

		const parsed = Number(normalized);
		return Number.isFinite(parsed) ? parsed : null;
	}

	function centerMapFromInputs() {
		const parsedLat = parseCoordinateInput(centerLat);
		const parsedLng = parseCoordinateInput(centerLng);

		if (parsedLat === null || parsedLng === null) {
			return;
		}

		if (Math.abs(parsedLat) > 90 || Math.abs(parsedLng) > 180) {
			return;
		}

		const center = {
			lat: clampLatitude(parsedLat),
			lng: normalizeLongitude(parsedLng)
		};

		onCenterCoordinates(center);
		setStatus(
			`${t('Map centered on', 'Mapa centrado en')} ${center.lat.toFixed(4)}, ${center.lng.toFixed(4)}`
		);
	}

	$effect(() => {
		boundsSource;
		if (boundsSource === 'draw' || boundsSource === 'none') {
			statusMessage = '';
			statusError = '';
		}
	});
</script>

<section class="project-content">
	<p class="intro">
		{t(
			'Inset Map Creator helps you build context maps quickly: it keeps the inset synchronized with the main map, lets you define your area of interest by loading a GeoJSON or drawing it manually, and exports the final result as SVG.',
			'Inset Map Creator te permite crear mapas de contexto de forma sencilla: sincroniza automaticamente el minimapa con el mapa principal, define tu area de interes cargando un GeoJSON o dibujandola manualmente, y exporta el resultado final en SVG.'
		)}
	</p>

	<input
		bind:this={fileInput}
		type="file"
		accept=".geojson,.json,application/geo+json,application/json"
		onchange={handleFileInputChange}
		hidden
	/>

	<div
		class="drop-zone"
		class:active={dropActive}
		ondragover={handleDragOver}
		ondragleave={handleDragLeave}
		ondrop={handleDrop}
		onclick={() => fileInput.click()}
		role="button"
		tabindex="0"
		onkeydown={(event) => {
			if (event.key === 'Enter' || event.key === ' ') fileInput.click();
		}}
	>
		<span class="drop-icon" aria-hidden="true">
			<svg viewBox="0 0 24 24" focusable="false" aria-hidden="true">
				<path
					d="M12 16V5m0 0-3.5 3.5M12 5l3.5 3.5M5 14.5V18h14v-3.5"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					stroke-linejoin="round"
				/>
			</svg>
		</span>
		<p>{t('Drop', 'Arrastra')} <code>bounding_box.geojson</code></p>
		<small>{t('or click to choose a file', 'Tambien puedes pulsar para elegir archivo')}</small>
	</div>

	<div class="row">
		<button type="button" class="primary" class:active={drawMode} onclick={toggleDrawMode}>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="lucide lucide-square h-3.5 w-3.5 mr-1.5"
				><rect width="18" height="18" x="3" y="3" rx="2" stroke-dasharray="1,5"></rect></svg
			>
			{drawMode
				? t('Drawing bbox...', 'Dibujando bbox...')
				: t('Draw bbox on map', 'Dibujar bbox en mapa')}
		</button>
		<button
			type="button"
			class="secondary clear-button"
			onclick={onClearBounds}
			aria-label={t('Clear bounding box', 'Limpiar bounding box')}
			title={t('Clear bounding box', 'Limpiar bounding box')}
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="lucide lucide-trash2 h-3.5 w-3.5 mr-1.5"
				><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path
					d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"
				></path><line x1="10" x2="10" y1="11" y2="17"></line><line x1="14" x2="14" y1="11" y2="17"
				></line></svg
			>
		</button>
	</div>

	<form
		class="coords"
		onsubmit={(event) => {
			event.preventDefault();
			centerMapFromInputs();
		}}
	>
		<label>
			<span>Lat</span>
			<input bind:value={centerLat} type="text" inputmode="decimal" placeholder={latPlaceholder} />
		</label>
		<label>
			<span>Lon</span>
			<input bind:value={centerLng} type="text" inputmode="decimal" placeholder={lngPlaceholder} />
		</label>
		<button type="submit" class="coords-submit">
			<svg
				xmlns="http://www.w3.org/2000/svg"
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="lucide lucide-map-pin h-3.5 w-3.5 mr-1.5"
				><path
					d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"
				></path><circle cx="12" cy="10" r="3"></circle></svg
			>
			<span>{t('Center coordinates', 'Centrar coordenadas')}</span>
		</button>
	</form>

	{#if statusError}
		<p class="status error">{statusError}</p>
	{:else if statusMessage}
		<p class="status">{statusMessage}</p>
	{/if}

	<details class="help-popover" bind:open={helpOpen}>
		<summary>
			<span>{t('How to use these options?', 'Como usar estas opciones?')}</span>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="help-chevron"
				aria-hidden="true"
				focusable="false"
			>
				<path d="m6 9 6 6 6-6"></path>
			</svg>
		</summary>
		<div class="help-content">
			<p>
				{t(
					'1) Drop a bbox GeoJSON to center map + inset automatically.',
					'1) Suelta un GeoJSON de bbox para centrar automaticamente mapa + inset.'
				)}
			</p>
			<p>
				{t(
					'2) Enable "Draw bbox on map" and drag over the main map.',
					'2) Activa "Dibujar bbox en mapa" y arrastra sobre el mapa grande.'
				)}
			</p>
			<p>
				{t(
					'3) Enter latitude/longitude to recenter the map instantly.',
					'3) Introduce coordenadas (lat/lon) para recentrar el mapa al instante.'
				)}
			</p>
		</div>
	</details>
</section>

<style>
	.project-content {
		display: grid;
		gap: 12px;
	}

	.intro {
		margin: 0;
		font-size: 0.84rem;
		line-height: 1.42;
		color: var(--ink-soft);
	}

	.drop-zone {
		display: grid;
		justify-items: center;
		text-align: center;
		gap: 6px;
		padding: 16px 12px;
		border-radius: calc(var(--radius) - 2px);
		border: 1.5px dashed #c7d2de;
		background: rgba(255, 255, 255, 0.48);
		cursor: pointer;
		transition:
			border-color 130ms ease,
			background 130ms ease,
			box-shadow 130ms ease;
	}

	.drop-zone:hover,
	.drop-zone:focus-visible,
	.drop-zone.active {
		background: rgba(247, 251, 255, 0.8);
		border-color: #9bb4cc;
		box-shadow: 0 0 0 3px rgba(43, 121, 194, 0.1);
	}

	.drop-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		inline-size: 24px;
		block-size: 24px;
		color: #6b7f93;
	}

	.drop-icon svg {
		inline-size: 22px;
		block-size: 22px;
	}

	.drop-zone p,
	.drop-zone small {
		margin: 0;
	}

	.drop-zone p {
		font-size: 0.79rem;
		font-weight: 600;
		color: var(--ink-strong);
	}

	.drop-zone code {
		font-size: 0.75rem;
		padding: 1px 4px;
		border: 1px solid rgba(16, 41, 65, 0.12);
		border-radius: 4px;
		background: rgba(241, 245, 249, 0.72);
	}

	.drop-zone small {
		font-size: 0.69rem;
		color: var(--ink-soft);
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 6px;
	}

	.row button,
	.coords-submit {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		border: 1px solid transparent;
		padding: 10px 10px;
		font-size: 0.76rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		cursor: pointer;
		border-radius: calc(var(--radius) - 2px);
	}

	.row button svg,
	.coords-submit svg {
		inline-size: 15px;
		block-size: 15px;
	}

	.row button.primary {
		background: linear-gradient(180deg, var(--accent) 0%, var(--accent-strong) 100%);
		border-color: var(--accent-strong);
		color: #f7fbff;
		box-shadow: 0 8px 18px rgba(27, 98, 159, 0.25);
	}

	.row button.primary.active {
		filter: saturate(1.15);
	}

	.row button.secondary {
		border-color: rgba(16, 41, 65, 0.12);
		background: rgba(241, 245, 249, 0.84);
		color: var(--ink-strong);
	}

	.clear-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0;
		inline-size: 46px;
		padding-inline: 0;
	}

	.clear-button svg {
		inline-size: 15px;
		block-size: 15px;
	}

	.row button:hover,
	.coords-submit:hover {
		transform: translateY(-1px);
	}

	.coords {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}

	.coords label {
		display: grid;
		gap: 2px;
		font-size: 0.72rem;
		font-weight: 600;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		color: var(--ink-soft);
		min-width: 0;
	}

	.coords input {
		border: 1px solid rgba(16, 41, 65, 0.24);
		padding: 8px 10px;
		border-radius: calc(var(--radius) - 2px);
		background: rgba(255, 255, 255, 0.76);
		font-weight: 400;
		font-family: 'IBM Plex Mono', 'Consolas', monospace;
		font-size: 0.92rem;
		width: 100%;
		min-width: 0;
	}

	.coords-submit {
		grid-column: 1 / span 2;
		background: linear-gradient(180deg, var(--accent) 0%, var(--accent-strong) 100%);
		border-color: var(--accent-strong);
		color: #f7fbff;
		box-shadow: 0 8px 18px rgba(27, 98, 159, 0.24);
	}

	.status {
		margin: 0;
		font-size: 0.7rem;
		color: var(--accent-strong);
		font-weight: 700;
	}

	.status.error {
		color: #9f2d2a;
	}

	.help-popover {
		border: 0;
		border-top: 1px solid #d1d9e2;
		background: transparent;
	}

	.help-popover summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 0 0;
		cursor: pointer;
		list-style: none;
		font-size: 0.86rem;
		font-weight: 700;
		letter-spacing: 0.01em;
		color: #5f6f81;
	}

	.help-chevron {
		inline-size: 16px;
		block-size: 16px;
		flex-shrink: 0;
		color: #64748b;
		transition: transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
	}

	.help-popover[open] > summary .help-chevron {
		transform: rotate(180deg);
	}

	.help-popover summary::-webkit-details-marker {
		display: none;
	}

	.help-popover summary::marker {
		content: '';
	}

	.help-content {
		display: grid;
		gap: 3px;
		padding: 6px 0 2px;
		font-size: 0.69rem;
		color: var(--ink-soft);
	}

	.help-content p {
		margin: 0;
	}

	@media (max-width: 760px) {
		.coords-submit {
			grid-column: 1;
		}

		.coords {
			grid-template-columns: 1fr;
		}
	}
</style>
