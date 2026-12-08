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
	ticketsUrl: 'https://concert.ua/uk/event/vivcekki-ta-kozuletti',
	ticketsLabelUk: 'КВИТКИ НА CONCERT.UA',
	ticketsLabelEn: 'TICKETS ON CONCERT.UA',
	ticketsHost: 'concert.ua/uk/event/vivcekki-ta-kozuletti',
	bgImage: '/posters/vivcekki-kozuletti-bg.webp',
	qrImage: '/posters/vivcekki-kozuletti-qr.svg'
} as const;
