<script>
	let { settings, onChange = () => {}, locale = 'en' } = $props();
	let styleDetailsOpen = $state(false);
	const isSpanish = $derived(locale === 'es');
	const t = (enText, esText) => (isSpanish ? esText : enText);

	const modes = [
		{ id: 'globe', label: 'Globe' },
		{ id: 'region', label: 'Region' }
	];

	function updateSetting(key, value) {
		onChange(key, value);
	}

	function updateNumber(key, value, fallback = 0) {
		const parsed = Number(value);
		updateSetting(key, Number.isFinite(parsed) ? parsed : fallback);
	}
</script>

<section class="controls-content">
	<div class="mode-switch" role="group" aria-label={t('Inset map mode', 'Tipo de inset map')}>
		{#each modes as mode}
			<button
				type="button"
				class:active={settings.mode === mode.id}
				onclick={() => updateSetting('mode', mode.id)}
			>
				{mode.id === 'globe' ? t('Globe', 'Globo') : t('Region', 'Region')}
			</button>
		{/each}
	</div>

	{#if settings.mode === 'region'}
		<label class="slider-row region-zoom-row">
			<span>{t('Region zoom', 'Zoom region')}: {settings.regionZoom.toFixed(1)}</span>
			<input
				type="range"
				min="0"
				max="8"
				step="0.1"
				value={settings.regionZoom}
				oninput={(event) => updateNumber('regionZoom', event.currentTarget.value, 2)}
			/>
		</label>
	{/if}

	<details class="style-details" bind:open={styleDetailsOpen}>
		<summary>
			<span class="style-summary-main">
				<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" class="style-summary-icon">
					<path
						d="M5 5h4v4H5V5Zm5 0h4v4h-4V5Zm5 0h4v4h-4V5ZM5 10h4v4H5v-4Zm5 0h4v4h-4v-4Zm5 0h4v4h-4v-4ZM5 15h4v4H5v-4Zm5 0h4v4h-4v-4Zm5 0h4v4h-4v-4Z"
						fill="none"
						stroke="currentColor"
						stroke-width="1.4"
						stroke-linejoin="round"
					/>
				</svg>
				<span>{t('Globe styles', 'Estilos del globo')}</span>
			</span>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="style-chevron"
				aria-hidden="true"
				focusable="false"
			>
				<path d="m6 9 6 6 6-6"></path>
			</svg>
		</summary>

		<div class="style-body">
			<div class="color-grid">
				<label class="style-field">
					<span>{t('Sea', 'Mar')}</span>
					<input
						class="swatch-input"
						type="color"
						value={settings.seaColor}
						oninput={(event) => updateSetting('seaColor', event.currentTarget.value)}
					/>
				</label>

				<label class="style-field">
					<span>{t('Land', 'Tierra')}</span>
					<input
						class="swatch-input"
						type="color"
						value={settings.landColor}
						oninput={(event) => updateSetting('landColor', event.currentTarget.value)}
					/>
				</label>

				<label class="style-field">
					<span>{t('Border', 'Frontera')}</span>
					<input
						class="swatch-input"
						type="color"
						value={settings.countryStrokeColor}
						oninput={(event) => updateSetting('countryStrokeColor', event.currentTarget.value)}
					/>
				</label>

				<label class="style-field">
					<span>{t('BBox', 'BBox')}</span>
					<input
						class="swatch-input"
						type="color"
						value={settings.bboxColor}
						oninput={(event) => updateSetting('bboxColor', event.currentTarget.value)}
					/>
				</label>

				<label class="style-field" class:disabled={!settings.showGraticule}>
					<span>{t('Graticule', 'Reticula')}</span>
					<input
						class="swatch-input"
						type="color"
						value={settings.graticuleColor}
						disabled={!settings.showGraticule}
						oninput={(event) => updateSetting('graticuleColor', event.currentTarget.value)}
					/>
				</label>

				<div class="style-field">
					<span>{t('Show', 'Mostrar')}</span>
					<button
						type="button"
						class="toggle-swatch"
						class:active={settings.showGraticule}
						onclick={() => updateSetting('showGraticule', !settings.showGraticule)}
						aria-label={t('Toggle graticule', 'Mostrar reticula')}
						aria-pressed={settings.showGraticule}
					>
						<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
							<path
								d="M4 6h16M4 12h16M4 18h16M6 4v16M12 4v16M18 4v16"
								fill="none"
								stroke="currentColor"
								stroke-width="1.6"
								stroke-linecap="round"
							/>
						</svg>
					</button>
				</div>
			</div>
		</div>
	</details>
</section>

<style>
	.controls-content {
		display: grid;
		gap: 12px;
	}

	.mode-switch {
		display: inline-grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		padding: 3px;
		border-radius: calc(var(--radius) - 2px);
		background: rgba(43, 121, 194, 0.08);
		border: 1px solid rgba(43, 121, 194, 0.2);
	}

	.mode-switch button {
		border: 1px solid transparent;
		padding: 8px 8px;
		border-radius: calc(var(--radius) - 2px);
		font-weight: 700;
		cursor: pointer;
		background: transparent;
		text-transform: uppercase;
		letter-spacing: 0.08em;
		font-size: 0.75rem;
	}

	.mode-switch button.active {
		background: var(--accent);
		color: #f7fbff;
		border-color: var(--accent-strong);
		box-shadow: inset 0 0 0 1px var(--accent-strong);
	}

	.style-details {
		border: 1px solid rgba(16, 41, 65, 0.16);
		border-radius: calc(var(--radius) - 2px);
		background: rgba(255, 255, 255, 0.5);
	}

	.style-details summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		list-style: none;
		cursor: pointer;
		padding: 8px 10px;
		font-size: 0.73rem;
		font-weight: 700;
		letter-spacing: 0.05em;
		text-transform: uppercase;
		color: var(--ink-strong);
	}

	.style-summary-main {
		display: inline-flex;
		align-items: center;
		gap: 7px;
	}
	.style-summary-main svg {
		width: 0.75rem;
		color: #2f6b9f;
	}

	.style-summary-icon {
		inline-size: 14px;
		block-size: 14px;
		color: var(--ink-soft);
	}

	.style-chevron {
		inline-size: 16px;
		block-size: 16px;
		flex-shrink: 0;
		color: #475569;
		transition: transform 200ms cubic-bezier(0.4, 0, 0.2, 1);
	}

	.style-details[open] > summary .style-chevron {
		transform: rotate(180deg);
	}

	.style-details summary::-webkit-details-marker {
		display: none;
	}

	.style-details summary::marker {
		content: '';
	}

	.style-body {
		display: grid;
		gap: 8px;
		padding: 0.5rem 1rem 1rem;
	}

	.slider-row {
		display: grid;
		gap: 4px;
		font-size: 0.7rem;
		color: var(--ink-soft);
	}

	.region-zoom-row {
		padding: 7px 8px;
		border: 1px solid rgba(16, 41, 65, 0.16);
		border-radius: calc(var(--radius) - 2px);
		background: rgba(255, 255, 255, 0.5);
	}

	.slider-row span {
		font-weight: 600;
	}

	input[type='range'] {
		width: 100%;
	}

	.color-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		column-gap: 8px;
		row-gap: 11px;
		justify-items: center;
	}

	.style-field {
		display: grid;
		justify-items: start;
		gap: 4px;
		font-size: 0.62rem;
		color: var(--ink-soft);
	}

	.style-field span {
		font-weight: 600;
		text-align: left;
	}

	.style-field.disabled {
		opacity: 0.42;
		pointer-events: none;
	}

	.swatch-input {
		appearance: none;
		-webkit-appearance: none;
		inline-size: 36px;
		block-size: 36px;
		padding: 3px;
		border: 2px solid #c1cfdc;
		border-radius: calc(var(--radius) - 2px);
		background: #f4f8fb;
		box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.86);
		cursor: pointer;
	}

	.swatch-input::-webkit-color-swatch-wrapper {
		padding: 0;
	}

	.swatch-input::-webkit-color-swatch {
		border: 0;
		border-radius: 3px;
	}

	.swatch-input::-moz-color-swatch {
		border: 0;
		border-radius: 3px;
	}

	.toggle-swatch {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		inline-size: 36px;
		block-size: 36px;
		padding: 0;
		border: 2px solid #2f6b9f;
		border-radius: calc(var(--radius) - 2px);
		background: #f7fbff;
		color: #2f6b9f;
		cursor: pointer;
	}

	.toggle-swatch svg {
		inline-size: 15px;
		block-size: 15px;
	}

	.toggle-swatch.active {
		background: rgba(43, 121, 194, 0.14);
	}

	@media (max-width: 760px) {
		.mode-switch button {
			padding: 7px 6px;
			font-size: 0.71rem;
		}

		.style-details summary {
			font-size: 0.68rem;
		}

		.color-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
