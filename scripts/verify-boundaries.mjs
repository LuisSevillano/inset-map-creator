import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { geoArea, geoCentroid, geoContains } from 'd3-geo';
import { feature as topojsonFeature } from 'topojson-client';

const rootDir = process.cwd();
const topologyFiles = [
	resolve(rootDir, 'static/data/countries.topo.json'),
	resolve(rootDir, 'static/data/countries.fast.topo.json')
];

const requiredIsoCodes = ['MAR', 'ESH', 'PRI', 'SXM'];

async function loadFeatureCollection(pathname) {
	const topology = JSON.parse(await readFile(pathname, 'utf8'));
	const objectName = Object.keys(topology.objects ?? {})[0];
	if (!objectName) throw new Error(`TopoJSON has no objects: ${pathname}`);
	return topojsonFeature(topology, topology.objects[objectName]);
}

function featureMapByIso(featureCollection) {
	const map = new Map();
	for (const feature of featureCollection.features ?? []) {
		const iso = feature.properties?.shapeISO;
		if (!iso || map.has(iso)) continue;
		map.set(iso, feature);
	}
	return map;
}

async function verifyFile(pathname) {
	const collection = await loadFeatureCollection(pathname);
	const byIso = featureMapByIso(collection);

	for (const iso of requiredIsoCodes) {
		if (!byIso.has(iso)) {
			throw new Error(`${pathname}: missing ${iso}`);
		}
	}

	const morocco = byIso.get('MAR');
	const westernSahara = byIso.get('ESH');
	const eshCentroid = geoCentroid(westernSahara);
	const marContainsEshCentroid = geoContains(morocco, eshCentroid);

	if (marContainsEshCentroid) {
		throw new Error(
			`${pathname}: MAR contains the centroid of ESH (possible merged or overlapping geometry)`
		);
	}

	const marArea = geoArea(morocco);
	const eshArea = geoArea(westernSahara);

	console.log(`OK ${pathname}`);
	console.log(`- features: ${collection.features.length}`);
	console.log(`- area MAR: ${marArea.toFixed(6)} sr`);
	console.log(`- area ESH: ${eshArea.toFixed(6)} sr`);
}

async function main() {
	for (const pathname of topologyFiles) {
		await verifyFile(pathname);
	}
	console.log('Boundary verification completed.');
}

main().catch((error) => {
	console.error(error.message);
	process.exit(1);
});
