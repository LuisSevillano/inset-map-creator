export function downloadSvg(svgElement, fileName = 'inset-map.svg') {
	if (!svgElement) return false;

	const clone = svgElement.cloneNode(true);
	clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
	clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

	const serializer = new XMLSerializer();
	const serialized = serializer.serializeToString(clone);
	const source = `<?xml version="1.0" standalone="no"?>\n${serialized}`;
	const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
	const blobUrl = URL.createObjectURL(blob);

	const link = document.createElement('a');
	link.href = blobUrl;
	link.download = fileName;
	link.click();

	URL.revokeObjectURL(blobUrl);
	return true;
}
