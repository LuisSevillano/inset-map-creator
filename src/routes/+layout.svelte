<script>
	import '../app.css';
	import { page } from '$app/state';
	import favicon from '$lib/assets/favicon.svg';

	let { children } = $props();

	const siteName = 'Inset Map Creator';
	const enTitle = 'Inset Map Creator | Context map generator';
	const esTitle = 'Inset Map Creator | Generador de mapas de contexto';
	const enDescription =
		'Interactive tool to build synchronized inset maps in globe or region mode, with GeoJSON bbox import, manual drawing, and SVG export.';
	const esDescription =
		'Herramienta para crear inset maps sincronizados en modo globo o region, con carga de bbox GeoJSON, dibujo manual y exportacion SVG.';
	const ogImagePath = '/thumbnail-insetmap.jpg';
	const defaultSiteUrl = 'https://luissevillano.net/inset-map-creator';
	const siteUrl = (import.meta.env.PUBLIC_SITE_URL ?? defaultSiteUrl).replace(/\/$/, '');
	const enUrl = siteUrl;
	const esUrl = `${siteUrl}/es`;
	const pathSegments = $derived(page.url.pathname.split('/').filter(Boolean));
	const isSpanish = $derived(pathSegments.at(-1) === 'es');
	const siteTitle = $derived(isSpanish ? esTitle : enTitle);
	const siteDescription = $derived(isSpanish ? esDescription : enDescription);
	const pageUrl = $derived(isSpanish ? esUrl : enUrl);
	const ogLocale = $derived(isSpanish ? 'es_ES' : 'en_US');
	const imageAlt = $derived(
		isSpanish ? 'Vista previa de Inset Map Creator' : 'Inset Map Creator preview'
	);
	const ogImageUrl = `${siteUrl}${ogImagePath}`;
	const isHttpsSite = siteUrl.startsWith('https://');

	$effect(() => {
		if (typeof document === 'undefined') return;
		document.documentElement.lang = isSpanish ? 'es' : 'en';
	});
</script>

<svelte:head>
	<title>{siteTitle}</title>
	<link rel="icon" href={favicon} />
	<meta name="description" content={siteDescription} />
	<meta name="keywords" content="inset map, context map, geojson, svg, maplibre" />
	<meta name="author" content={siteName} />
	<meta name="application-name" content={siteName} />
	<meta name="robots" content="index, follow" />
	<meta name="theme-color" content="#356a97" />

	<meta property="og:type" content="website" />
	<meta property="og:locale" content={ogLocale} />
	<meta property="og:site_name" content={siteName} />
	<meta property="og:title" content={siteTitle} />
	<meta property="og:description" content={siteDescription} />
	<meta property="og:url" content={pageUrl} />
	<meta property="og:image" content={ogImageUrl} />
	{#if isHttpsSite}
		<meta property="og:image:secure_url" content={ogImageUrl} />
	{/if}
	<meta property="og:image:type" content="image/jpeg" />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={imageAlt} />
	<link rel="canonical" href={pageUrl} />
	<link rel="alternate" hreflang="en" href={enUrl} />
	<link rel="alternate" hreflang="es" href={esUrl} />
	<link rel="alternate" hreflang="x-default" href={enUrl} />

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={siteTitle} />
	<meta name="twitter:description" content={siteDescription} />
	<meta name="twitter:image" content={ogImageUrl} />
	<meta name="twitter:image:alt" content={imageAlt} />
</svelte:head>

{@render children()}
