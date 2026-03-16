const MAX_MERCATOR_LAT = 85.05113;
const MIN_BOUNDS_SPAN = 0.0001;

export function clampLatitude(latitude) {
	if (!Number.isFinite(latitude)) return 0;
	return Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, latitude));
}

export function normalizeLongitude(longitude) {
	if (!Number.isFinite(longitude)) return 0;
	return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

function normalizeBoundLongitude(longitude) {
	const normalized = normalizeLongitude(longitude);
	if (normalized === -180 && longitude > 0) return 180;
	return normalized;
}

function createRing(west, south, east, north, segments = 36) {
	const ring = [];

	for (let i = 0; i <= segments; i += 1) {
		const t = i / segments;
		ring.push([west + (east - west) * t, north]);
	}

	for (let i = 1; i <= segments; i += 1) {
		const t = i / segments;
		ring.push([east, north + (south - north) * t]);
	}

	for (let i = 1; i <= segments; i += 1) {
		const t = i / segments;
		ring.push([east + (west - east) * t, south]);
	}

	for (let i = 1; i < segments; i += 1) {
		const t = i / segments;
		ring.push([west, south + (north - south) * t]);
	}

	if (ring.length) ring.push(ring[0]);
	return ring;
}

function createPolygonFeature(west, south, east, north, segments) {
	return {
		type: 'Feature',
		properties: {},
		geometry: {
			type: 'Polygon',
			coordinates: [createRing(west, south, east, north, segments)]
		}
	};
}

export function viewportToFeatures(bounds, segments = 36) {
	if (!bounds) return [];

	const south = clampLatitude(Math.min(bounds.south, bounds.north));
	const north = clampLatitude(Math.max(bounds.south, bounds.north));

	if (Math.abs(north - south) < MIN_BOUNDS_SPAN) return [];

	const west = normalizeBoundLongitude(bounds.west);
	const east = normalizeBoundLongitude(bounds.east);

	if (Math.abs(east - west) < MIN_BOUNDS_SPAN) return [];

	if (west <= east) {
		return [createPolygonFeature(west, south, east, north, segments)];
	}

	return [
		createPolygonFeature(west, south, 180, north, segments),
		createPolygonFeature(-180, south, east, north, segments)
	];
}

function sanitizeBounds(rawBounds) {
	if (!rawBounds || typeof rawBounds !== 'object') {
		throw new Error('Invalid bounding box');
	}

	const rawWest = Number(rawBounds.west);
	const rawSouth = Number(rawBounds.south);
	const rawEast = Number(rawBounds.east);
	const rawNorth = Number(rawBounds.north);

	if (
		!Number.isFinite(rawWest) ||
		!Number.isFinite(rawSouth) ||
		!Number.isFinite(rawEast) ||
		!Number.isFinite(rawNorth)
	) {
		throw new Error('Bounding box contains non-numeric coordinates');
	}

	const south = clampLatitude(Math.min(rawSouth, rawNorth));
	const north = clampLatitude(Math.max(rawSouth, rawNorth));

	if (Math.abs(north - south) < MIN_BOUNDS_SPAN) {
		throw new Error('Bounding box has no valid height');
	}

	const west = normalizeBoundLongitude(rawWest);
	const east = normalizeBoundLongitude(rawEast);

	if (Math.abs(east - west) < MIN_BOUNDS_SPAN) {
		throw new Error('Bounding box has no valid width');
	}

	return { west, south, east, north };
}

function boundsFromBboxArray(bbox) {
	if (!Array.isArray(bbox) || bbox.length < 4) return null;
	return {
		west: bbox[0],
		south: bbox[1],
		east: bbox[2],
		north: bbox[3]
	};
}

function boundsFromObject(candidate) {
	if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;

	if ('west' in candidate && 'south' in candidate && 'east' in candidate && 'north' in candidate) {
		return {
			west: candidate.west,
			south: candidate.south,
			east: candidate.east,
			north: candidate.north
		};
	}

	if (
		'minLon' in candidate &&
		'minLat' in candidate &&
		'maxLon' in candidate &&
		'maxLat' in candidate
	) {
		return {
			west: candidate.minLon,
			south: candidate.minLat,
			east: candidate.maxLon,
			north: candidate.maxLat
		};
	}

	if ('xmin' in candidate && 'ymin' in candidate && 'xmax' in candidate && 'ymax' in candidate) {
		return {
			west: candidate.xmin,
			south: candidate.ymin,
			east: candidate.xmax,
			north: candidate.ymax
		};
	}

	if ('left' in candidate && 'bottom' in candidate && 'right' in candidate && 'top' in candidate) {
		return {
			west: candidate.left,
			south: candidate.bottom,
			east: candidate.right,
			north: candidate.top
		};
	}

	return null;
}

function boundsFromUnknownValue(value) {
	return boundsFromBboxArray(value) ?? boundsFromObject(value);
}

function findExplicitBounds(geojson) {
	const candidates = [
		geojson.bbox,
		geojson.bounding_box,
		geojson.boundingBox,
		geojson.properties?.bbox,
		geojson.properties?.bounding_box,
		geojson.properties?.boundingBox
	];

	if (geojson.type === 'Feature') {
		candidates.push(
			geojson.geometry?.bbox,
			geojson.geometry?.bounding_box,
			geojson.geometry?.boundingBox,
			geojson.geometry?.properties?.bbox,
			geojson.geometry?.properties?.bounding_box,
			geojson.geometry?.properties?.boundingBox
		);
	}

	if (geojson.type === 'FeatureCollection' && Array.isArray(geojson.features)) {
		for (const feature of geojson.features) {
			if (!feature || typeof feature !== 'object') continue;
			candidates.push(
				feature.bbox,
				feature.bounding_box,
				feature.boundingBox,
				feature.properties?.bbox,
				feature.properties?.bounding_box,
				feature.properties?.boundingBox,
				feature.geometry?.bbox,
				feature.geometry?.bounding_box,
				feature.geometry?.boundingBox,
				feature.geometry?.properties?.bbox,
				feature.geometry?.properties?.bounding_box,
				feature.geometry?.properties?.boundingBox
			);
		}
	}

	for (const candidate of candidates) {
		const bounds = boundsFromUnknownValue(candidate);
		if (bounds) return bounds;
	}

	return null;
}

function updateAccumulator(accumulator, lngValue, latValue) {
	const lng = Number(lngValue);
	const lat = Number(latValue);

	if (!Number.isFinite(lng) || !Number.isFinite(lat)) return;

	accumulator.west = Math.min(accumulator.west, lng);
	accumulator.south = Math.min(accumulator.south, lat);
	accumulator.east = Math.max(accumulator.east, lng);
	accumulator.north = Math.max(accumulator.north, lat);
	accumulator.found = true;
}

function scanCoordinates(coordinates, accumulator) {
	if (!Array.isArray(coordinates)) return;

	if (coordinates.length >= 2) {
		const [lngValue, latValue] = coordinates;
		if (Number.isFinite(Number(lngValue)) && Number.isFinite(Number(latValue))) {
			updateAccumulator(accumulator, lngValue, latValue);
			return;
		}
	}

	for (const value of coordinates) {
		scanCoordinates(value, accumulator);
	}
}

function scanGeoJsonNode(node, accumulator) {
	if (!node || typeof node !== 'object') return;

	if (node.type === 'FeatureCollection' && Array.isArray(node.features)) {
		for (const feature of node.features) {
			scanGeoJsonNode(feature, accumulator);
		}
		return;
	}

	if (node.type === 'Feature') {
		scanGeoJsonNode(node.geometry, accumulator);
		return;
	}

	if (node.type === 'GeometryCollection' && Array.isArray(node.geometries)) {
		for (const geometry of node.geometries) {
			scanGeoJsonNode(geometry, accumulator);
		}
		return;
	}

	if ('coordinates' in node) {
		scanCoordinates(node.coordinates, accumulator);
	}
}

function boundsFromCoordinates(geojson) {
	const accumulator = {
		west: Infinity,
		south: Infinity,
		east: -Infinity,
		north: -Infinity,
		found: false
	};

	scanGeoJsonNode(geojson, accumulator);

	if (!accumulator.found) return null;

	return {
		west: accumulator.west,
		south: accumulator.south,
		east: accumulator.east,
		north: accumulator.north
	};
}

export function extractBoundsFromGeoJson(geojson) {
	if (!geojson || typeof geojson !== 'object') {
		throw new Error('Invalid GeoJSON');
	}

	const explicitBounds = findExplicitBounds(geojson);
	if (explicitBounds) {
		return sanitizeBounds(explicitBounds);
	}

	const coordinateBounds = boundsFromCoordinates(geojson);
	if (!coordinateBounds) {
		throw new Error('GeoJSON has no valid coordinates');
	}

	return sanitizeBounds(coordinateBounds);
}

export function extractBoundsFromGeoJsonText(rawText) {
	let parsed;
	try {
		parsed = JSON.parse(rawText);
	} catch {
		throw new Error('Invalid GeoJSON file (malformed JSON)');
	}

	return extractBoundsFromGeoJson(parsed);
}
