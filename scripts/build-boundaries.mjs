import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = resolve(rootDir, 'static', 'data');
const tmpDir = resolve(rootDir, '.tmp');
const mergedGeoJsonPath = resolve(tmpDir, 'countries.merged.geojson');
const fullTopologyPath = resolve(dataDir, 'countries.topo.json');
const fastTopologyPath = resolve(dataDir, 'countries.fast.topo.json');
const reportPath = resolve(dataDir, 'boundaries.build-report.json');

const SOURCE_URLS = {
	open: 'https://www.geoboundaries.org/api/current/gbOpen/ALL/ADM0/',
	humanitarian: 'https://www.geoboundaries.org/api/current/gbHumanitarian/ALL/ADM0/'
};

const BUILD_CONFIG = {
	overrideFromHumanitarian: ['MAR'],
	addMissingFromHumanitarian: true,
	full: {
		simplify: '4%',
		filterIslands: 'none'
	},
	fast: {
		simplify: '1.2%',
		filterIslands: '250km2'
	},
	quantization: '1e5',
	concurrency: 10,
	retries: 4
};

function sleep(milliseconds) {
	return new Promise((resolvePromise) => setTimeout(resolvePromise, milliseconds));
}

async function fetchJsonWithRetry(url, retries = BUILD_CONFIG.retries) {
	let lastError;

	for (let attempt = 1; attempt <= retries; attempt += 1) {
		try {
			const response = await fetch(url);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}
			return await response.json();
		} catch (error) {
			lastError = error;
			if (attempt < retries) {
				await sleep(220 * attempt);
			}
		}
	}

	throw lastError;
}

async function mapLimit(items, limit, worker) {
	const results = new Array(items.length);
	let cursor = 0;

	async function runWorker() {
		while (true) {
			const index = cursor;
			cursor += 1;
			if (index >= items.length) return;
			results[index] = await worker(items[index], index);
		}
	}

	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, runWorker));
	return results;
}

function normalizeMetadata(records, sourceTier) {
	return records.map((record) => ({
		...record,
		sourceTier,
		downloadUrl: record.simplifiedGeometryGeoJSON ?? record.gjDownloadURL
	}));
}

function pickMetadata(openRecords, humanitarianRecords) {
	const openByIso = new Map(openRecords.map((record) => [record.boundaryISO, record]));
	const humanitarianByIso = new Map(
		humanitarianRecords.map((record) => [record.boundaryISO, record])
	);

	const selected = new Map(openByIso);

	for (const iso of BUILD_CONFIG.overrideFromHumanitarian) {
		if (humanitarianByIso.has(iso)) {
			selected.set(iso, humanitarianByIso.get(iso));
		}
	}

	if (BUILD_CONFIG.addMissingFromHumanitarian) {
		for (const [iso, record] of humanitarianByIso) {
			if (!selected.has(iso)) {
				selected.set(iso, record);
			}
		}
	}

	return [...selected.values()].sort((a, b) => a.boundaryISO.localeCompare(b.boundaryISO));
}

async function downloadMergedFeatures(metadataRecords) {
	const featureGroups = await mapLimit(
		metadataRecords,
		BUILD_CONFIG.concurrency,
		async (record) => {
			if (!record.downloadUrl) {
				throw new Error(`Missing download URL for ${record.boundaryISO}`);
			}

			const geometry = await fetchJsonWithRetry(record.downloadUrl);
			const features = geometry.features ?? [];

			return features.map((feature) => ({
				...feature,
				properties: {
					...(feature.properties ?? {}),
					shapeISO: record.boundaryISO,
					shapeName: record.boundaryName,
					sourceTier: record.sourceTier,
					sourceBoundaryId: record.boundaryID
				}
			}));
		}
	);

	return featureGroups.flat();
}

async function runMapshaper(args) {
	await execFileAsync('npm', ['exec', '--', 'mapshaper', ...args], {
		cwd: rootDir,
		maxBuffer: 1024 * 1024 * 24
	});
}

async function fileSize(pathname) {
	const fileStat = await stat(pathname);
	return fileStat.size;
}

function humanSize(bytes) {
	if (bytes < 1024) return `${bytes} B`;
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function toRelative(pathname) {
	return pathname.replace(`${rootDir}/`, '');
}

async function main() {
	await mkdir(dataDir, { recursive: true });
	await mkdir(tmpDir, { recursive: true });

	console.log('Downloading geoBoundaries metadata...');
	const openRecords = normalizeMetadata(await fetchJsonWithRetry(SOURCE_URLS.open), 'gbOpen');
	const humanitarianRecords = normalizeMetadata(
		await fetchJsonWithRetry(SOURCE_URLS.humanitarian),
		'gbHumanitarian'
	);

	const selectedMetadata = pickMetadata(openRecords, humanitarianRecords);
	console.log(`Selected records: ${selectedMetadata.length}`);

	const mergedFeatures = await downloadMergedFeatures(selectedMetadata);
	const mergedCollection = {
		type: 'FeatureCollection',
		name: 'geoBoundaries-ADM0-editorial',
		features: mergedFeatures
	};

	await writeFile(mergedGeoJsonPath, JSON.stringify(mergedCollection));
	console.log(`Temporary GeoJSON written to ${mergedGeoJsonPath}`);

	const fullCommand = [
		mergedGeoJsonPath,
		'-clean',
		'-snap',
		'-simplify',
		'weighted',
		BUILD_CONFIG.full.simplify,
		'keep-shapes',
		'-o',
		'format=topojson',
		`quantization=${BUILD_CONFIG.quantization}`,
		'force',
		fullTopologyPath
	];

	const fastCommand = [
		mergedGeoJsonPath,
		'-clean',
		'-snap',
		'-simplify',
		'weighted',
		BUILD_CONFIG.fast.simplify,
		'keep-shapes',
		'-filter-islands',
		`min-area=${BUILD_CONFIG.fast.filterIslands}`,
		'-o',
		'format=topojson',
		`quantization=${BUILD_CONFIG.quantization}`,
		'force',
		fastTopologyPath
	];

	console.log('Generating countries.topo.json...');
	await runMapshaper(fullCommand);

	console.log('Generating countries.fast.topo.json...');
	await runMapshaper(fastCommand);

	const fullSize = await fileSize(fullTopologyPath);
	const fastSize = await fileSize(fastTopologyPath);

	const report = {
		generatedAt: new Date().toISOString(),
		sourceUrls: SOURCE_URLS,
		buildConfig: BUILD_CONFIG,
		commands: {
			full: `mapshaper ${toRelative(mergedGeoJsonPath)} -clean -snap -simplify weighted ${BUILD_CONFIG.full.simplify} keep-shapes -o format=topojson quantization=${BUILD_CONFIG.quantization} force ${toRelative(fullTopologyPath)}`,
			fast: `mapshaper ${toRelative(mergedGeoJsonPath)} -clean -snap -simplify weighted ${BUILD_CONFIG.fast.simplify} keep-shapes -filter-islands min-area=${BUILD_CONFIG.fast.filterIslands} -o format=topojson quantization=${BUILD_CONFIG.quantization} force ${toRelative(fastTopologyPath)}`
		},
		selectedIsoCodes: selectedMetadata.map((record) => record.boundaryISO),
		outputFiles: {
			[toRelative(fullTopologyPath)]: {
				sizeBytes: fullSize,
				sizeHuman: humanSize(fullSize)
			},
			[toRelative(fastTopologyPath)]: {
				sizeBytes: fastSize,
				sizeHuman: humanSize(fastSize)
			}
		}
	};

	await writeFile(reportPath, JSON.stringify(report, null, 2));
	await rm(mergedGeoJsonPath, { force: true });

	console.log('Build completed');
	console.log(`- countries.topo.json: ${humanSize(fullSize)}`);
	console.log(`- countries.fast.topo.json: ${humanSize(fastSize)}`);
	console.log(`- report: ${reportPath}`);
}

main().catch((error) => {
	console.error('Error generating boundaries:', error);
	process.exit(1);
});
