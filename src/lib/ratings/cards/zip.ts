import { zipSync } from 'fflate';

export function buildCardsZip(files: ReadonlyArray<{ name: string; bytes: Uint8Array }>): Uint8Array {
	const entries: Record<string, Uint8Array> = {};
	for (const f of files) {
		entries[f.name] = f.bytes;
	}
	return zipSync(entries, { level: 6 });
}

export function triggerBlobDownload(bytes: Uint8Array, mime: string, filename: string): void {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	const blob = new Blob([copy.buffer], { type: mime });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.appendChild(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function openBlobPreview(bytes: Uint8Array, filename: string): void {
	const copy = new Uint8Array(bytes.byteLength);
	copy.set(bytes);
	const blob = new Blob([copy.buffer], { type: 'application/pdf' });
	const url = URL.createObjectURL(blob);
	const win = window.open(url, '_blank', 'noopener');
	if (!win) {
		URL.revokeObjectURL(url);
		// Запасний шлях для iOS Safari, якщо спливаюче вікно заблоковано
		triggerBlobDownload(bytes, 'application/pdf', filename);
		return;
	}
	setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
