export interface VivcekkiShowtime {
	dateUk: string;
	dateEn: string;
	times: readonly string[];
}

export const UART_VIVCEKKI_A1 = {
	id: 'uart-vivcekki-a1' as const,
	slug: 'uart-vivcekki-a1',
	deptUk: 'Департамент культури, туризму та охорони культурної спадщини Одеської міської ради',
	deptEn: 'Department of Culture, Tourism and Cultural Heritage Protection of Odesa City Council',
	inviteLinesUk: ['Навчальний театр «UArt»', 'та Вільям Шекспір запрошують на новорічну виставу'],
	inviteLinesEn: ['Educational Theatre “UArt”', '& William Shakespeare invite you to a New Year’s performance'],
	titleUk: 'Вівцеккі та Козулетті',
	titleEn: 'Vivcekki & Kozuletti',
	subtitleUk: 'Новорічна казка для всієї родини',
	subtitleEn: 'A New Year’s Fairy Tale for the Whole Family',
	leadLinesUk: [
		'Зустрічаємо рік Кози та Вівці по-італійськи — голосно, весело й яскраво!',
		'Ромео Вівцеккі та Джульєтта Козулетті доведуть, що шекспірівські пристрасті можуть бути неймовірно смішними, а Різдвяне диво здатне помирити кого завгодно!'
	],
	leadLinesEn: [
		'Welcoming the Year of the Goat and Sheep Italian-style — loud, joyful, and bright!',
		'Romeo Vivcekki and Julietta Kozuletti prove that Shakespearean passions can be hilariously funny, and a Christmas miracle can reconcile anyone!'
	],
	verseUk: [
		'Дві рівні за шляхетністю родини',
		'З Одеси зустрічають вас на сцені,',
		'Різдвяний настрій та ялиночки зелені,',
		'Веселий сміх та пристрасті шалені —',
		'Пориньте з нами в казку на годину!'
	],
	verseEn: [
		'Two households, both alike in dignity,',
		'In fair Odesa welcome you on stage,',
		'With festive spirit, evergreens, and glee,',
		'Wild passions, laughter, joy for every age —',
		'Dive into our fairy tale for an hour!'
	],
	highlightsLinesUk: ['Море сміху, інтерактив, казковий Санта Клаус', 'та найтепліші емоції для всієї родини!'],
	highlightsLinesEn: ['Loads of laughter, interactive fun, magical Santa Claus,', 'and the warmest emotions for the whole family!'],
	bonusUk: 'Бонус для маленьких глядачів — святкова фотосесія із Сантою одразу після вистави!',
	bonusEn: 'Bonus for young guests — a festive photo session with Santa right after the show!',
	durationUk: 'Тривалість: 1 година',
	durationEn: 'Duration: 1 hour',
	familyBadgeUk: 'Для всієї родини',
	familyBadgeEn: 'Family friendly',
	showtimes: [
		{
			dateUk: '23 грудня',
			dateEn: 'Dec 23',
			times: ['11:00', '13:00']
		},
		{
			dateUk: '24 грудня',
			dateEn: 'Dec 24',
			times: ['11:00', '13:00']
		}
	] as readonly VivcekkiShowtime[],
	ticketsUrl: 'https://concert.ua/uk/events/vivtsekki-ta-kozuletti-odesa',
	ticketsLabelUk: 'КВИТКИ НА CONCERT.UA',
	ticketsLabelEn: 'TICKETS ON CONCERT.UA',
	ticketsHost: 'concert.ua/uk/events/vivtsekki-ta-kozuletti-odesa',
	bgImage: '/posters/vivcekki-kozuletti-bg.webp',
	qrImage: '/posters/vivcekki-kozuletti-qr.svg'
} as const;

export const UART_VIVCEKKI_A1_CLEAN_SHOWTIMES: readonly VivcekkiShowtime[] = [
	{ dateUk: '23 грудня', dateEn: 'Dec 23', times: ['11:00', '13:00', '15:00'] },
	{ dateUk: '24 грудня', dateEn: 'Dec 24', times: ['11:00', '13:00', '15:00'] }
];

export interface VivcekkiAccent {
	id: 'burgundy' | 'crimson' | 'emerald' | 'teal' | 'navy' | 'plum' | 'gold';
	hex: string;
	soft: string;
	border: string;
	uk: string;
	en: string;
}

export const VIVCEKKI_ACCENTS: readonly VivcekkiAccent[] = [
	{ id: 'burgundy', hex: '#8b1e24', soft: 'rgba(139, 30, 36, 0.12)', border: 'rgba(139, 30, 36, 0.35)', uk: 'Святковий бордо (#8b1e24)', en: 'Festive Burgundy (#8b1e24)' },
	{ id: 'crimson', hex: '#b91c1c', soft: 'rgba(185, 28, 28, 0.12)', border: 'rgba(185, 28, 28, 0.35)', uk: 'Різдвяний рубін (#b91c1c)', en: 'Christmas Ruby (#b91c1c)' },
	{ id: 'emerald', hex: '#14532d', soft: 'rgba(20, 83, 45, 0.12)', border: 'rgba(20, 83, 45, 0.35)', uk: 'Хвойний смарагд (#14532d)', en: 'Pine Emerald (#14532d)' },
	{ id: 'teal', hex: '#0f5257', soft: 'rgba(15, 82, 87, 0.12)', border: 'rgba(15, 82, 87, 0.35)', uk: 'Зимова бірюза (#0f5257)', en: 'Winter Teal (#0f5257)' },
	{ id: 'navy', hex: '#1e3a5f', soft: 'rgba(30, 58, 95, 0.12)', border: 'rgba(30, 58, 95, 0.35)', uk: 'Нічний сапфір (#1e3a5f)', en: 'Midnight Navy (#1e3a5f)' },
	{ id: 'plum', hex: '#581c4c', soft: 'rgba(88, 28, 76, 0.12)', border: 'rgba(88, 28, 76, 0.35)', uk: 'Театральна слива (#581c4c)', en: 'Theatrical Plum (#581c4c)' },
	{ id: 'gold', hex: '#92400e', soft: 'rgba(146, 64, 14, 0.12)', border: 'rgba(146, 64, 14, 0.35)', uk: 'Тепле золото (#92400e)', en: 'Warm Gold (#92400e)' }
];

export const UART_VIVCEKKI_TICKETS = {
	id: 'uart-vivcekki-tickets' as const,
	slug: 'uart-vivcekki-tickets',
	ticketCount: 4,
	ticketLabelUk: 'КВИТОК',
	ticketLabelEn: 'TICKET',
	inviteUk: 'Навчальний театр «UArt» запрошує на виставу',
	inviteEn: 'Educational Theatre “UArt” invites you to',
	titleUk: 'Вівцеккі та Козулетті',
	titleEn: 'Vivcekki & Kozuletti',
	subtitleUk: 'Новорічна казка для всієї родини',
	subtitleEn: 'A New Year’s Fairy Tale for the Whole Family',
	dateUk: '24 грудня 2026',
	dateEn: 'December 24, 2026',
	dayUk: 'четвер',
	dayEn: 'Thursday',
	time: '15:00',
	venueUk: 'м. Одеса, вул. Софіївська, 24',
	venueEn: '24 Sofiivska St., Odesa',
	hallUk: 'Велика зала',
	hallEn: 'Great Hall',
	bonusUk: 'Бонус: святкова фотосесія із Сантою одразу після вистави!',
	bonusEn: 'Bonus: festive photo session with Santa right after the show!',
	bgImage: '/posters/vivcekki-kozuletti-tickets-bg.webp'
} as const;

export const UART_VIVCEKKI_NIGHT_A1 = {
	id: 'uart-vivcekki-night-a1' as const,
	slug: 'uart-vivcekki-night-a1',
	titleUk: 'Вівцеккі та Козулетті',
	titleEn: 'Vivcekki & Kozuletti',
	showtimes: [
		{ dateUk: '23 грудня', dateEn: 'Dec 23', times: ['15:00', '17:00'] },
		{ dateUk: '24 грудня', dateEn: 'Dec 24', times: ['15:00', '17:00'] }
	] as readonly VivcekkiShowtime[],
	ticketsLabelUk: 'КВИТКИ:',
	ticketsLabelEn: 'TICKETS:',
	ticketsUrl: UART_VIVCEKKI_A1.ticketsUrl,
	ticketsHost: UART_VIVCEKKI_A1.ticketsHost,
	bgImage: '/posters/vivcekki-kozuletti-night-bg.webp',
	qrImage: UART_VIVCEKKI_A1.qrImage,
	concertBadgeImage: '/posters/concert-ua-badge.webp'
} as const;
