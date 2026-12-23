/** Фірмові кольори й накреслення шрифту: їх малюють і розділи брендбуку, і плитки огляду. */

export const BRAND_COLORS = [
	{
		hex: '#ffed00',
		rgb: '255, 237, 0',
		cssVar: '--palette-yellow',
		textColor: '#1d1d1d'
	},
	{
		hex: '#00b5ec',
		rgb: '0, 181, 236',
		cssVar: '--palette-blue',
		textColor: '#1d1d1d'
	},
	{
		hex: '#e20413',
		rgb: '226, 4, 19',
		cssVar: '--palette-red',
		textColor: '#ffffff'
	},
	{
		hex: '#f9b31d',
		rgb: '249, 179, 29',
		cssVar: '--palette-orange',
		textColor: '#1d1d1d'
	},
	{
		hex: '#cfe2f3',
		rgb: '207, 226, 243',
		cssVar: '--palette-sky',
		textColor: '#1d1d1d'
	},
	{
		hex: '#1d1d1d',
		rgb: '29, 29, 29',
		cssVar: '--palette-black',
		textColor: '#ffffff'
	}
];

export const BRAND_FONT_WEIGHTS = [
	{
		weight: '700',
		name: 'Bold (700)',
		role: 'Головні заголовки сторінок (H1, H2), афіші, дати премʼєр та акцентні цифри.',
		sample: 'Одеська театральна школа'
	},
	{
		weight: '500',
		name: 'Medium (500)',
		role: 'Підзаголовки (H3, H4), навігаційне меню, назви ролей, кнопки дій та бейджі.',
		sample: 'Акторська майстерність, сценічна мова та вокал'
	},
	{
		weight: '400',
		name: 'Regular (400)',
		role: 'Основний масив тексту, описи вистав, біографії випускників та документація.',
		sample: 'Школа відкриває двері у світ театрального мистецтва та високої культури.'
	}
];
