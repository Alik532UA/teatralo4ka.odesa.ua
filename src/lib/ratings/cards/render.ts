import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
	CARD_CONTENT_WIDTH,
	CARD_HEIGHT,
	CARD_MARGIN_X,
	CARD_WIDTH,
	fitSingleLine,
	formatCardPersonName,
	type CardDataInput
} from './layout.ts';

interface LoadedAssets {
	regular: ArrayBuffer;
	bold: ArrayBuffer;
	logoPng: ArrayBuffer | null;
}

let assetsPromise: Promise<LoadedAssets> | null = null;

async function loadAssets(): Promise<LoadedAssets> {
	if (!assetsPromise) {
		assetsPromise = (async () => {
			try {
				const [regRes, boldRes, logoRes] = await Promise.all([
					fetch('/ratings/fonts/Tinos-Regular.ttf'),
					fetch('/ratings/fonts/Tinos-Bold.ttf'),
					fetch('/calendar/calendar-masks-logo.png').catch(() => null)
				]);
				if (!regRes.ok || !boldRes.ok) {
					throw new Error('Не вдалося завантажити шрифти Tinos (/ratings/fonts/).');
				}
				return {
					regular: await regRes.arrayBuffer(),
					bold: await boldRes.arrayBuffer(),
					logoPng: logoRes && logoRes.ok ? await logoRes.arrayBuffer() : null
				};
			} catch (err) {
				// Дозволяємо повторну спробу після тимчасової помилки мережі.
				assetsPromise = null;
				throw err;
			}
		})();
	}
	return assetsPromise;
}

const FIXED_DATE = new Date('2026-12-31T00:00:00.000Z');

/**
 * Генерація PDF табеля (A4 альбомна 842×596 pt) у браузері (06 §1–4).
 * Детермінований вивід: фіксовані дати створення/зміни документа.
 */
export async function renderReportCardPdf(data: CardDataInput): Promise<Uint8Array> {
	const assets = await loadAssets();
	const doc = await PDFDocument.create();
	doc.registerFontkit(fontkit);
	doc.setCreationDate(FIXED_DATE);
	doc.setModificationDate(FIXED_DATE);
	doc.setTitle(`Табель успішності — ${data.groupCode} ${data.studentDisplayName}`);

	const fontRegular = await doc.embedFont(assets.regular, { subset: true });
	const fontBold = await doc.embedFont(assets.bold, { subset: true });

	const page = doc.addPage([CARD_WIDTH, CARD_HEIGHT]);
	const black = rgb(0, 0, 0);

	const drawCentered = (text: string, y: number, size: number, bold = false) => {
		const font = bold ? fontBold : fontRegular;
		const w = font.widthOfTextAtSize(text, size);
		page.drawText(text, { x: (CARD_WIDTH - w) / 2, y, size, font, color: black });
	};

	// Шапка (06 §1 п.1–4)
	drawCentered('Одеська театральна школа', 548, 16, true);
	drawCentered('Т А Б Е Л Ь   У С П І Ш Н О С Т І', 524, 16, true);

	const studentFormatted = formatCardPersonName(data.studentDisplayName);
	const line3Full = `Учня групи ${data.groupCode} ${studentFormatted}`;
	drawCentered(line3Full, 496, 14, true);

	const masterFormatted = formatCardPersonName(data.masterName || '—');
	const fitted = fitSingleLine(
		[
			`${data.departmentTitle},`,
			`Викладач з фаху ${masterFormatted},`,
			`${data.yearLabel} навчальний рік`
		],
		(text, size) => fontRegular.widthOfTextAtSize(text, size),
		CARD_CONTENT_WIDTH,
		14,
		11
	);
	drawCentered(fitted.text, 474, fitted.fontSize, false);

	// Таблиця (06 §1 п.5)
	const colWidths = [30, 210, 72, 66, 72, 66, 60, 72, 80];
	const tableX = CARD_MARGIN_X;
	const tableTop = 450;
	const headerH1 = 22;
	const headerH2 = 42;
	const rowCount = Math.max(9, data.rows.length);
	const rowH = rowCount > 9 ? Math.floor(234 / rowCount) : 26;
	const tableBottom = tableTop - headerH1 - headerH2 - rowCount * rowH;

	// Зовнішня рамка 1.5 pt
	page.drawRectangle({
		x: tableX,
		y: tableBottom,
		width: CARD_CONTENT_WIDTH,
		height: tableTop - tableBottom,
		borderColor: black,
		borderWidth: 1.5
	});

	// Вертикальні лінії (0.75 pt)
	let cx = tableX;
	for (let i = 0; i < colWidths.length - 1; i += 1) {
		cx += colWidths[i];
		const topY = i >= 2 ? tableTop - headerH1 : tableTop;
		page.drawLine({ start: { x: cx, y: tableBottom }, end: { x: cx, y: topY }, thickness: 0.75, color: black });
	}

	// Горизонтальна лінія під «Оцінки» (тільки над колонками 2..8)
	const gradesStartX = tableX + colWidths[0] + colWidths[1];
	page.drawLine({
		start: { x: gradesStartX, y: tableTop - headerH1 },
		end: { x: tableX + CARD_CONTENT_WIDTH, y: tableTop - headerH1 },
		thickness: 0.75,
		color: black
	});

	const headerBottomY = tableTop - headerH1 - headerH2;
	page.drawLine({
		start: { x: tableX, y: headerBottomY },
		end: { x: tableX + CARD_CONTENT_WIDTH, y: headerBottomY },
		thickness: 1.2,
		color: black
	});

	const drawCellCenter = (text: string, x: number, width: number, y: number, size: number, bold = false) => {
		const font = bold ? fontBold : fontRegular;
		const lines = text.split('\n');
		const lineH = size + 2;
		const startY = y + ((lines.length - 1) * lineH) / 2;
		lines.forEach((line, idx) => {
			const w = font.widthOfTextAtSize(line, size);
			page.drawText(line, { x: x + (width - w) / 2, y: startY - idx * lineH, size, font, color: black });
		});
	};

	// Заголовки колонок
	drawCellCenter('№', tableX, colWidths[0], tableTop - (headerH1 + headerH2) / 2 - 4, 10, true);
	drawCellCenter('Предмети', tableX + colWidths[0], colWidths[1], tableTop - (headerH1 + headerH2) / 2 - 4, 10, true);
	drawCellCenter('Оцінки', gradesStartX, CARD_CONTENT_WIDTH - colWidths[0] - colWidths[1], tableTop - headerH1 / 2 - 4, 10, true);

	const subHeaders = [
		'Контрольний\nзахід',
		'За І\nсеместр',
		'Контрольний\nзахід',
		'За ІІ\nсеместр',
		'За\nіспити',
		'За рік\n(підсумкові)',
		'Примітки'
	];
	let hx = gradesStartX;
	subHeaders.forEach((label, idx) => {
		drawCellCenter(label, hx, colWidths[idx + 2], headerBottomY + headerH2 / 2 - 4, 9, true);
		hx += colWidths[idx + 2];
	});

	// Рядки даних (1..9+)
	for (let r = 0; r < rowCount; r += 1) {
		const rowTop = headerBottomY - r * rowH;
		const rowBottom = rowTop - rowH;
		if (r < rowCount - 1) {
			page.drawLine({ start: { x: tableX, y: rowBottom }, end: { x: tableX + CARD_CONTENT_WIDTH, y: rowBottom }, thickness: 0.75, color: black });
		}
		const midY = rowBottom + rowH / 2 - 4;
		drawCellCenter(String(r + 1), tableX, colWidths[0], midY, 12, false);
		const item = data.rows[r];
		if (!item) continue;
		page.drawText(item.title, {
			x: tableX + colWidths[0] + 6,
			y: midY,
			size: item.title.length > 28 ? 10 : 12,
			font: fontRegular,
			color: black
		});
		const vals = [
			item.ctl1 !== null ? String(item.ctl1) : '',
			item.s1 !== null ? String(item.s1) : '',
			item.ctl2 !== null ? String(item.ctl2) : '',
			item.s2 !== null ? String(item.s2) : '',
			item.exam !== null ? String(item.exam) : '',
			item.year !== null ? String(item.year) : '',
			item.note
		];
		let vx = gradesStartX;
		vals.forEach((val, idx) => {
			if (val) drawCellCenter(val, vx, colWidths[idx + 2], midY, 12, false);
			vx += colWidths[idx + 2];
		});
	}

	// Логотип ліворуч (06 §1 п.6)
	if (assets.logoPng) {
		const img = await doc.embedPng(assets.logoPng);
		const size = Math.min(120, Math.max(84, tableBottom - 26));
		page.drawImage(img, { x: tableX + 8, y: Math.max(18, tableBottom - size - 14), width: size, height: size });
	}

	// Підписи праворуч
	const sigX = tableX + 260;
	const sigY = Math.min(tableBottom - 28, 120);
	page.drawText('Підсумки навчального року:', { x: sigX, y: sigY, size: 12, font: fontRegular, color: black });
	page.drawText('Директор', { x: sigX, y: sigY - 28, size: 12, font: fontRegular, color: black });
	page.drawText(data.director, { x: sigX + 64, y: sigY - 28, size: 12, font: fontBold, color: black });
	page.drawText('Заступник директора з навчальної роботи', { x: sigX, y: sigY - 54, size: 12, font: fontRegular, color: black });
	page.drawText(data.deputy, { x: sigX + 250, y: sigY - 54, size: 12, font: fontBold, color: black });

	return doc.save({ useObjectStreams: false });
}
