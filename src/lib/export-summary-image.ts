import { toBlob } from 'html-to-image';

/** Capture a DOM node (the on-screen summary card) as a PNG blob. */
export async function captureElementPng(el: HTMLElement): Promise<Blob> {
	// Wait a frame so layout/fonts settle before rasterizing.
	await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

	const blob = await toBlob(el, {
		pixelRatio: 2,
		cacheBust: true,
		// Match the card cream so any transparent edges stay consistent
		backgroundColor: '#f9f7f2',
		// Leave room for the card’s soft shadow
		style: {
			margin: '0'
		},
		filter: (node) => !(node instanceof HTMLElement && node.dataset.exportIgnore === 'true')
	});

	if (!blob) throw new Error('Could not create image');
	return blob;
}
