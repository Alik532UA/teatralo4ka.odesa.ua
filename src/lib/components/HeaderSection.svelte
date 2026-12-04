<script lang="ts">
	import LogoIcon from "./LogoIcon.svelte";
	import TickerBanner from "./TickerBanner.svelte";
	import HeaderSettingsPanel from "./HeaderSettingsPanel.svelte";
	import SettingsIcon from "./icons/SettingsIcon.svelte";
	import { Menu, X, Search } from "@lucide/svelte";
	import { focusTrap } from "#lib/utils/focusTrap";
	import { customScroll } from "#lib/utils/customScroll";
	import SearchOverlay from "./SearchOverlay.svelte";
	import { fly, fade } from "svelte/transition";
	import { cubicInOut } from "svelte/easing";
	import { ui } from "#lib/controllers/ui.svelte";
	import { changeLanguage } from "#lib/i18n/switchLanguage";
	import { withLocale, type Locale } from "#lib/i18n/routing";
	import { t, locale } from "svelte-i18n";
	import { page } from "$app/state";
	import {
		isPathActive,
		menuConfigToFlatItems,
		menuConfigToGroups,
		resolvedHref,
		withOverflowGroup,
		type NavItem,
	} from "#lib/utils/navigation";
	import {
		getHeaderSettings,
		getCachedHeaderSettings,
		DEFAULT_HEADER_SETTINGS,
		type HeaderSettings,
	} from "#lib/services/settings";
	import { browser } from "$app/env";
	import { onMount, untrack } from "svelte";
	import { goto } from "$app/navigation";

	let scrolled = $state(false);
	let settingsOpen = $state(false);
	let navOpen = $state(false);
	let settingsRef: HTMLElement | null = $state(null);
	let mobileSettingsRef: HTMLElement | null = $state(null);
	let navRef: HTMLElement | null = $state(null);
	let showTicker = $state(false);
	let mobileNavScrollY = $state(0);
	let mobileNavClientHeight = $state(0);
	let mobileNavScrollHeight = $state(0);
	let mobileNavEl = $state<HTMLElement | null>(null);

	const canScrollUp = $derived(mobileNavScrollY > 10);
	const canScrollDown = $derived(
		mobileNavScrollHeight - mobileNavClientHeight - mobileNavScrollY > 10,
	);

	function syncMenuUrl(isOpen: boolean, isSettings: boolean) {
		if (!browser) return;
		const url = new URL((page.shallow?.url ?? page.url).href);
		const current = url.searchParams.get("menu");
		const target = isOpen ? (isSettings ? "settings" : "open") : null;
		if (current !== target) {
			if (target) {
				url.searchParams.set("menu", target);
			} else {
				url.searchParams.delete("menu");
			}
			goto(url.pathname + url.search + url.hash, { state: {}, shallow: true, replace: true });
		}
	}

	// Початкова синхронізація зі стану URL (?menu=open | ?menu=settings) при першому монтуванні
	onMount(() => {
		const param = (page.shallow?.url ?? page.url).searchParams.get("menu");
		if (param === "settings") {
			if (!ui.isMenuOpen) ui.toggleMenu();
			settingsOpen = true;
		} else if (param === "open") {
			if (!ui.isMenuOpen) ui.toggleMenu();
			settingsOpen = false;
		}
	});

	// Синхронізація URL при відкритті/закритті меню чи налаштувань
	$effect(() => {
		const isOpen = ui.isMenuOpen;
		const isSettings = settingsOpen;
		untrack(() => {
			if (browser) {
				syncMenuUrl(isOpen, isSettings);
			}
		});
	});

	$effect(() => {
		if (ui.isMenuOpen && mobileNavEl) {
			// Оновлюємо початкові значення при відкритті
			mobileNavScrollHeight = mobileNavEl.scrollHeight;
			mobileNavClientHeight = mobileNavEl.clientHeight;
			mobileNavScrollY = mobileNavEl.scrollTop;
		}
	});

	$effect(() => {
		if (browser) {
			if (showTicker) {
				document.documentElement.style.setProperty(
					"--ticker-height",
					"65px",
				);
				document.documentElement.classList.add("ticker-active");

				const ticker = headerSettings.ticker;
				if (ticker?.enableGrayscale) {
					const strength = (ticker.grayscaleStrength ?? 60) / 100;
					const brightness = 1 - strength * 0.2; // Dim slightly based on strength
					document.documentElement.style.setProperty(
						"--ticker-grayscale",
						`${strength}`,
					);
					document.documentElement.style.setProperty(
						"--ticker-brightness",
						`${brightness}`,
					);
				} else {
					document.documentElement.style.setProperty(
						"--ticker-grayscale",
						"0",
					);
					document.documentElement.style.setProperty(
						"--ticker-brightness",
						"1",
					);
				}
			} else {
				document.documentElement.style.setProperty(
					"--ticker-height",
					"0px",
				);
				document.documentElement.classList.remove("ticker-active");
			}
		}
	});

	// Try to load from localStorage cache first for instant render (no FOUC)
	const cached = browser ? getCachedHeaderSettings() : null;
	let headerSettings = $state<Omit<HeaderSettings, "updatedAt">>(
		cached ?? { ...DEFAULT_HEADER_SETTINGS },
	);
	let headerReady = $state(!!cached);
	let navParentRef = $state<HTMLElement | null>(null);
	let ghostContainerRef = $state<HTMLElement | null>(null);
	let availableWidth = $state(0);
	let fitCount = $state(999);

	$effect(() => {
		if (browser && navParentRef) {
			const observer = new ResizeObserver((entries) => {
				requestAnimationFrame(() => entries[0] && (availableWidth = entries[0].contentRect.width));
			});
			observer.observe(navParentRef);
			return () => observer.disconnect();
		}
	});

	$effect(() => {
		// Unified measurement and calculation
		if (browser && ghostContainerRef && availableWidth > 0) {
			const items = ghostContainerRef.querySelectorAll(
				".header__nav-item--ghost",
			);
			const widths = Array.from(items).map(
				(el) => el.getBoundingClientRect().width,
			);

			const GAP = 16;
			const navItemsLen = navItems.length;
			const navItemsWidths = widths.slice(0, navItemsLen);
			const fixedWidths = widths.slice(navItemsLen);

			// Calculate total width needed for fixed items (CTA, Burger, Settings)
			const totalFixedW =
				fixedWidths.reduce((sum, w) => sum + w, 0) +
				(fixedWidths.length > 1 ? (fixedWidths.length - 1) * GAP : 0);

			// Space for dynamic links
			// Increased safety buffer to 40px to trigger hiding EARLIER
			let remainingWidth = availableWidth - totalFixedW - 40;
			if (fixedWidths.length > 0 && navItemsLen > 0)
				remainingWidth -= GAP;

			let currentWidth = 0;
			let count = 0;

			for (let i = 0; i < navItemsWidths.length; i++) {
				const itemW = navItemsWidths[i] + (i > 0 ? GAP : 0);
				if (currentWidth + itemW <= remainingWidth) {
					currentWidth += itemW;
					count++;
				} else {
					break;
				}
			}
			fitCount = count;
		}
	});

	$effect(() => {
		getHeaderSettings()
			.then((result) => {
				if (result) {
					headerSettings = {
						cta: result.cta ?? DEFAULT_HEADER_SETTINGS.cta,
						headerBar:
							result.headerBar ??
							DEFAULT_HEADER_SETTINGS.headerBar,
						navDropdown:
							result.navDropdown ??
							DEFAULT_HEADER_SETTINGS.navDropdown,
						mobileOverlay:
							result.mobileOverlay ??
							DEFAULT_HEADER_SETTINGS.mobileOverlay,
						debugPanel:
							result.debugPanel ??
							DEFAULT_HEADER_SETTINGS.debugPanel,
						ticker: result.ticker ?? DEFAULT_HEADER_SETTINGS.ticker,
					};

					// Типові значення від адміністратора — лише для того, хто сам нічого
					// не вибирав. Рішення «чий вибір головніший» живе в контролері, а не
					// тут: цей компонент лише передає щойно прочитані налаштування.
					ui.applyDefaults(headerSettings.debugPanel);
				}
			})
			.catch(console.error)
			.finally(() => {
				headerReady = true;
			});
	});

	$effect(() => {
		const handlePreview = (e: CustomEvent) => {
			untrack(() => {
				if (headerSettings) {
					headerSettings.ticker = {
						...headerSettings.ticker,
						...e.detail,
					};
				}
			});
		};
		window.addEventListener(
			"ticker-preview",
			handlePreview as EventListener,
		);
		return () =>
			window.removeEventListener(
				"ticker-preview",
				handlePreview as EventListener,
			);
	});

	// Smart interaction state: ignore click for 1s after hover open
	let lastNavHoverTime = 0;
	/*
	 * Накладка пошуку — стан у СПІЛЬНОМУ контролері, а не тут.
	 *
	 * Кнопок дві (настільна й мобільна), і доти цього вистачало для локального
	 * прапорця. Але пошук тепер відкриває ще й клавіша «S», а літерні
	 * скорочення сайту живуть в ОДНОМУ місці — `ui/ServiceLayer`, разом із
	 * темою й мовою. Другий обробник на `window` тут означав би другу власність
	 * над клавіатурою, і `keyboard-ownership.test.ts` на це й сварився —
	 * справедливо: саме так і зникало піаніно від клавіші «L».
	 */


	let lastSettingsHoverTime = 0;
	const CLICK_IGNORE_MS = 1000;

	function handleNavMouseEnter() {
		if (!navOpen) {
			if (settingsOpen) settingsOpen = false;
			navOpen = true;
			lastNavHoverTime = Date.now();
		}
	}

	function handleNavClick() {
		const now = Date.now();
		if (now - lastNavHoverTime < CLICK_IGNORE_MS) return;
		toggleNav();
	}

	function handleSettingsMouseEnter() {
		if (!settingsOpen) {
			if (navOpen) navOpen = false;
			settingsOpen = true;
			lastSettingsHoverTime = Date.now();
		}
	}

	function handleSettingsClick() {
		const now = Date.now();
		if (now - lastSettingsHoverTime < CLICK_IGNORE_MS) return;
		toggleSettings();
	}

	function toggleSettings() {
		if (navOpen) navOpen = false;
		settingsOpen = !settingsOpen;
	}

	function toggleNav() {
		if (settingsOpen) settingsOpen = false;
		navOpen = !navOpen;
	}

	function closeSettings() {
		settingsOpen = false;
	}

	function closeNav() {
		navOpen = false;
	}

	// Перемикання мови живе в `i18n/switchLanguage`: споживачів у нього два — ця
	// кнопка й гаряча клавіша `L` у службовому шарі.

	const navItems = $derived(
		menuConfigToFlatItems(headerSettings.headerBar, $locale ?? "uk"),
	);
	const hiddenNavItems = $derived(navItems.slice(fitCount));

	const navDropdownGroups = $derived(
		menuConfigToGroups(headerSettings.navDropdown, $locale ?? "uk"),
	);

	// Оголошено до mobileNavGroups навмисно: `$derived` обчислює вираз одразу,
	// на відміну від колишнього `$derived.by`, який відкладав виклик.
	const ctaHref = $derived(
		resolvedHref(
			headerSettings.cta.href,
			headerSettings.cta.linkType,
			$locale ?? "uk",
		),
	);

	const dynamicDropdownGroups = $derived(
		withOverflowGroup(navDropdownGroups, hiddenNavItems, $t("nav.more")),
	);

	const rawMobileNavGroups = $derived(
		menuConfigToGroups(headerSettings.mobileOverlay, $locale ?? "uk"),
	);

	const mobileNavGroups = $derived(
		headerSettings.cta.visible && ctaHref
			? rawMobileNavGroups
					.map((group) => ({
						...group,
						items: group.items.filter(
							(it) => !isPathActive(it.href, ctaHref),
						),
					}))
					.filter((group) => group.items.length > 0 || group.title)
			: rawMobileNavGroups,
	);

	function isCtaItem(item: NavItem): boolean {
		return headerSettings.cta.visible && item.href === ctaHref;
	}

	$effect(() => {
		const handleScroll = () => {
			scrolled = window.scrollY > 20;
		};
		window.addEventListener("scroll", handleScroll, { passive: true });
		return () => window.removeEventListener("scroll", handleScroll);
	});

	$effect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (settingsOpen) {
				if (ui.isMenuOpen) {
					if (
						mobileSettingsRef &&
						!mobileSettingsRef.contains(e.target as Node)
					) {
						closeSettings();
					}
				} else if (
					settingsRef &&
					!settingsRef.contains(e.target as Node)
				) {
					closeSettings();
				}
			}
			if (navOpen && navRef && !navRef.contains(e.target as Node)) {
				closeNav();
			}
		};

		if (settingsOpen || navOpen) {
			document.addEventListener("mousedown", handleClickOutside);
			return () =>
				document.removeEventListener("mousedown", handleClickOutside);
		}
	});
</script>


<a href="#main-content" class="skip-link" data-testid="skip-content-link">
	{$t("nav.skipToContent")}
</a>

<header
	class="header"
	class:scrolled
	class:menu-open={ui.isMenuOpen}
	id="main-header"
	data-testid="header-container"
>
	{#if headerReady}
		<TickerBanner
			visible={headerSettings.ticker?.visible ?? true}
			mode={headerSettings.ticker?.mode ?? "time"}
			startTime={headerSettings.ticker?.startTime ?? "09:00"}
			endTime={headerSettings.ticker?.endTime ?? "09:03"}
			preview={headerSettings.ticker?.preview ?? false}
			enableSound={headerSettings.ticker?.enableSound ?? false}
			bind:show={showTicker}
		/>
	{/if}
	<div class="header__inner">
		<div class="header__logo-area" data-testid="logo-area-container">
			<a
				href={withLocale("/", (($locale as string) || "uk") as Locale)}
				class="header__logo-link"
				aria-label={$t("nav.toHome")}
				onclick={ui.closeMenu}
				data-testid="logo-home-link"
			>
				<LogoIcon size="large" />
			</a>
		</div>

		<div class="header__bar" data-testid="header-bar-container">
			{#if headerReady}
				<div
					class="header__desktop-nav-group"
					data-testid="header-desktop-nav-section"
				>
					<nav
						class="header__nav"
						aria-label={$t("nav.mainMenu")}
						id="main-nav"
						data-testid="header-nav-menu"
						bind:this={navParentRef}
					>
						<!-- Ghost menu for measuring (hidden from view) -->
						<ul
							class="header__nav-list header__nav-list--ghost"
							aria-hidden="true"
							bind:this={ghostContainerRef}
						>
							{#each navItems as item (item.id)}
								<li
									class="header__nav-item header__nav-item--ghost"
								>
									<span class="header__nav-link"
										>{item.label}</span
									>
								</li>
							{/each}
							{#if headerSettings.cta.visible}
								<li
									class="header__nav-item header__nav-item--ghost"
								>
									<div
										class="btn btn-outline header__cta"
										class:active={isPathActive(
											page.url.pathname,
											ctaHref,
										)}
									>
										{$locale === "uk"
											? headerSettings.cta.labelUk
											: headerSettings.cta.labelEn}
									</div>
								</li>
							{/if}
							<li
								class="header__nav-item header__nav-item--ghost"
							>
								<div
									class="header__burger header__burger--desktop"
								>
									<Menu size={24} />
								</div>
							</li>
							<li
								class="header__nav-item header__nav-item--ghost"
							>
								<div class="header__burger">
									<SettingsIcon size={24} />
								</div>
							</li>
						</ul>

						<ul
							class="header__nav-list"
							data-testid="nav-list-menu"
						>
							{#each navItems as item, i (item.id)}
								<li
									class="header__nav-item"
									class:header__nav-item--hidden={i >=
										fitCount}
									data-testid={`nav-item-${i}-container`}
								>
									<a
										href={item.href}
										class="header__nav-link"
										class:active={isPathActive(
											page.url.pathname,
											item.href,
										)}
										data-testid={`nav-link-${i}`}
									>
										{item.label}
									</a>
								</li>
							{/each}

							{#if headerSettings.cta.visible}
								<li
									class="header__nav-item"
									data-testid="admission-cta-item"
								>
									<a
										href={ctaHref}
										class="btn btn-outline header__cta"
										class:active={isPathActive(
											page.url.pathname,
											ctaHref,
										)}
										id="header-cta"
										data-testid="admission-cta-btn"
									>
										{$locale === "uk"
											? headerSettings.cta.labelUk
											: headerSettings.cta.labelEn}
									</a>
								</li>
							{/if}

							<!-- Desktop Nav Manager (Burger) -->
							<!-- role="group" стояв на самому <li>, і це ламало семантику
					     списку: елемент з явною роллю перестає бути listitem, тож
					     axe справедливо повідомляв, що <ul> містить не-<li>. Роль і
					     обробник переїхали на внутрішній <div>; <li> лишився чистим. -->
							<li class="header__nav-item">
								<div
									class="header__nav-manager"
									bind:this={navRef}
									data-testid="header-nav-manager-section"
									onmouseenter={handleNavMouseEnter} oncontextmenu={(e) => { e.preventDefault(); closeNav(); ui.siteMapOpen = true; }}
									role="group"
								>
									<button
										class="header__burger header__burger--desktop"
										class:open={navOpen}
										onclick={handleNavClick}
										aria-label={$t("nav.openMenu")}
										aria-expanded={navOpen}
										data-testid="burger-menu-btn"
									>
										<Menu size={24} />
										<span class="header__search-tooltip" role="tooltip" data-testid="header-burger-tooltip">{$t("nav.burgerContextMenuHint")}</span>
									</button>

									{#if navOpen}
										<div
											class="dropdown-menu-unified header__nav-dropdown"
											data-testid="nav-dropdown-menu"
											in:fly={{ y: 10, duration: 200 }}
											out:fly={{ y: 10, duration: 150 }}
											onmouseleave={closeNav}
											role="menu"
											tabindex="-1"
										>
											{#each dynamicDropdownGroups as group, gIndex (group.id)}
												<div
													class="header__nav-dropdown-group"
													data-testid={`nav-dropdown-section-${gIndex}`}
												>
													{#if group.title}
														{#if group.titleHref}
															<a
																href={group.titleHref}
																class="dropdown-label-unified header__nav-dropdown-label header__nav-dropdown-label--link"
																data-testid={`nav-dropdown-section-${gIndex}-link`}
																>{group.title}</a
															>
														{:else}
															<span
																class="dropdown-label-unified header__nav-dropdown-label"
																>{group.title}</span
															>
														{/if}
													{/if}
													<ul
														class="header__nav-dropdown-list"
													>
														{#each group.items as item, i (item.id)}
															<li>
																<a
																	href={item.href}
																	class="header__nav-dropdown-link"
																	class:header__nav-dropdown-cta={isCtaItem(
																		item,
																	)}
																	class:active={isPathActive(
																		page.url
																			.pathname,
																		item.href,
																	)}
																	onclick={closeNav}
																	data-testid={`nav-dropdown-link-${gIndex}-${i}`}
																>
																	{item.label}
																</a>
															</li>
														{/each}
													</ul>
												</div>
												{#if gIndex < dynamicDropdownGroups.length - 1}
													<div
														class="header__nav-dropdown-divider"
													></div>
												{/if}
											{/each}
											<div class="header__nav-dropdown-divider"></div>
											<button type="button" class="header__nav-dropdown-link" style="justify-content: space-between;" onclick={() => { closeNav(); ui.siteMapOpen = true; }} data-testid="nav-dropdown-extended-menu-btn">
												<span>{$t("nav.extendedMenu")}</span>
												<span style="font-size: 0.72rem; padding: 1px 5px; border-radius: 3px; border: 1px solid currentColor; opacity: 0.75;">E</span>
											</button>
										</div>
									{/if}
								</div>
							</li>

							<!-- Пошук: між меню та налаштуваннями. Накладку малює окремий
					     компонент у корені розмітки — тут лише кнопка. -->
							<li class="header__nav-item">
								<button
									class="header__burger header__burger--desktop"
									onclick={() => {
										navOpen = false;
										settingsOpen = false;
										ui.searchOpen = true;
									}}
									aria-label={$t("search.open")}
									aria-expanded={ui.searchOpen}
									data-testid="header-search-btn"
								>
									<Search size={24} />
									<span
										class="header__search-tooltip"
										role="tooltip"
										data-testid="header-search-tooltip"
									>
										{$t("search.tooltip", { default: "Пошук\nгаряча клавіша S" })}
									</span>
								</button>
							</li>

							<!-- Desktop Settings -->
							<!-- Та сама причина, що й у блоці вище: роль на <li> ламає список. -->
							<li class="header__nav-item">
								<div
									class="header__settings header__settings--desktop"
									class:open={settingsOpen}
									bind:this={settingsRef}
									data-testid="header-settings-container"
									onmouseenter={handleSettingsMouseEnter}
									role="group"
									aria-label={$t("settings.title")}
								>
									<button
										class="header__burger"
										aria-label={$t("settings.title")}
										onclick={handleSettingsClick}
										aria-expanded={settingsOpen}
										data-testid="header-settings-btn"
									>
										<SettingsIcon size={24} />
									</button>
									{#if settingsOpen}
										<div
											class="header__settings-popover"
											onmouseleave={closeSettings}
											role="presentation"
											data-testid="settings-popover-menu"
											{@attach customScroll()}
										>
											<HeaderSettingsPanel
												isOpen={settingsOpen}
												onChangeLang={changeLanguage}
												debugPanel={headerSettings.debugPanel}
											/>
										</div>
									{/if}
								</div>
							</li>
						</ul>
					</nav>
				</div>

				<!-- На мобільному окремої кнопки налаштувань у шапці немає — вони всередині
		     оверлея меню. Тому пошук стоїть поруч із бургером. -->
				<button
					class="header__burger header__search-mobile"
					onclick={() => {
						settingsOpen = false;
						ui.closeMenu();
						ui.searchOpen = true;
					}}
					aria-label={$t("search.open")}
					aria-expanded={ui.searchOpen}
					data-testid="header-search-mobile-btn"
				>
					<Search size={20} />
				</button>

				<button
					class="header__burger header__burger--mobile"
					onclick={() => {
						settingsOpen = false;
						ui.toggleMenu();
					}}
					aria-label={$t("nav.openMenu")}
					aria-expanded={ui.isMenuOpen}
					id="burger-menu"
					data-testid="burger-menu-mobile-btn"
				>
					<span class="header__burger-text">{$t("nav.menu")}</span>
					<Menu size={20} />
				</button>
			{/if}
		</div>
	</div>

	{#if ui.isMenuOpen}
		<div
			class="header__mobile-backdrop"
			in:fade={{ duration: 150, easing: cubicInOut }}
			out:fade={{ duration: 200, delay: 100, easing: cubicInOut }}
			data-testid="mobile-backdrop"
		></div>
		<div
			class="header__mobile-overlay"
			role="dialog"
			aria-modal="true"
			in:fly={{
				y: -24,
				duration: 260,
				opacity: 0.2,
				easing: cubicInOut,
				delay: 100,
			}}
			out:fly={{
				y: -24,
				duration: 220,
				opacity: 0.2,
				easing: cubicInOut,
			}}
			data-testid="mobile-overlay-container"
			{@attach focusTrap()}
		>
			<div
				class="header__mobile-controls"
				data-testid="mobile-controls-toolbar"
			>
				<div
					class="header__settings header__settings--mobile"
					class:open={settingsOpen}
					bind:this={mobileSettingsRef}
					data-testid="header-settings-mobile-container"
				>
					<button
						class="header__settings-btn"
						aria-label={$t("settings.title")}
						onclick={toggleSettings}
						aria-expanded={settingsOpen}
						data-testid="settings-mobile-btn"
					>
						<SettingsIcon size={24} />
					</button>
					{#if settingsOpen}
						<div
							class="header__settings-backdrop-mobile"
							in:fade={{ duration: 150 }}
							out:fade={{ duration: 150 }}
							onclick={() => (settingsOpen = false)}
							onkeydown={(e) => {
								if (e.key === "Escape") settingsOpen = false;
							}}
							role="button"
							tabindex="-1"
							aria-label="Close settings"
						></div>
						<div
							class="header__settings-popover header__settings-popover--mobile"
							data-testid="settings-popover-mobile-menu"
						>
							<div class="header__settings-mobile-header">
								<span class="header__settings-mobile-title"
									>{$t("settings.title")}</span
								>
								<button
									class="header__mobile-close header__mobile-close--settings"
									onclick={closeSettings}
									aria-label={$t("common.close")}
									data-testid="settings-mobile-close-btn"
								>
									<X size={20} />
								</button>
							</div>
							<div
								class="header__settings-mobile-body"
								{@attach customScroll({
									rightOffset: -3,
									alignThumb: "center",
								})}
							>
								<HeaderSettingsPanel
									isOpen={settingsOpen}
									mobile
									onChangeLang={changeLanguage}
									debugPanel={headerSettings.debugPanel}
								/>
							</div>
						</div>
					{/if}
				</div>

				<button
					class="header__mobile-close"
					onclick={ui.closeMenu}
					aria-label={$t("nav.closeMenu")}
					data-testid="mobile-close-btn"
				>
					<X size={24} />
				</button>
			</div>

			<div class="header__mobile-nav-wrapper">
				<div
					class="header__mobile-scroll-hint header__mobile-scroll-hint--top"
					class:visible={canScrollUp}
				></div>
				<div
					class="header__mobile-scroll-hint header__mobile-scroll-hint--bottom"
					class:visible={canScrollDown}
				></div>

				<nav
					aria-label={$t("nav.mobileMenu")}
					data-testid="mobile-nav-menu"
					class="header__mobile-nav"
					bind:this={mobileNavEl}
					{@attach customScroll({ alignThumb: "right" })}
					onscroll={(e) => {
						mobileNavScrollY = e.currentTarget.scrollTop;
						mobileNavScrollHeight = e.currentTarget.scrollHeight;
					}}
					bind:clientHeight={mobileNavClientHeight}
				>
					<div
						class="header__mobile-container"
						data-testid="mobile-nav-container"
					>
						<ul
							class="header__mobile-list"
							data-testid="mobile-nav-list-menu"
						>
							{#if headerSettings.cta.visible}
								<li
									class="header__mobile-cta-item"
									data-testid="mobile-nav-cta-container"
									in:fly={{
										y: 20,
										duration: 400,
										delay: 100,
										easing: cubicInOut,
									}}
								>
									<a
										href={ctaHref}
										class="header__mobile-link header__mobile-cta"
										class:active={isPathActive(
											page.url.pathname,
											ctaHref,
										)}
										onclick={ui.closeMenu}
										data-testid="mobile-nav-cta-btn"
									>
										{$locale === "uk"
											? headerSettings.cta.labelUk
											: headerSettings.cta.labelEn}
									</a>
								</li>
							{/if}
							{#each mobileNavGroups as group, gIndex (group.id)}
								<li
									class="header__mobile-group"
									data-testid={`mobile-nav-section-${gIndex}`}
									in:fly={{
										y: 20,
										duration: 400,
										delay: 150 + gIndex * 80,
										easing: cubicInOut,
									}}
								>
									{#if group.title}
										{#if group.titleHref}
											<a
												href={group.titleHref}
												class="header__mobile-group-title header__mobile-group-title--link"
												>{group.title}</a
											>
										{:else}
											<h3
												class="header__mobile-group-title"
											>
												{group.title}
											</h3>
										{/if}
									{/if}
									<ul class="header__mobile-sublist">
										{#each group.items as item, i (item.id)}
											<li
												data-testid={`mobile-nav-item-${gIndex}-${i}-container`}
												class="header__mobile-subitem"
											>
												<a
													href={item.href}
													class="header__mobile-link"
													class:header__mobile-cta={isCtaItem(
														item,
													)}
													class:active={isPathActive(
														page.url.pathname,
														item.href,
													)}
													onclick={ui.closeMenu}
													data-testid={`mobile-nav-link-${gIndex}-${i}`}
												>
													{item.label}
												</a>
											</li>
										{/each}
									</ul>
								</li>
							{/each}
						</ul>
					</div>
				</nav>
			</div>
		</div>
	{/if}
</header>

<SearchOverlay bind:open={ui.searchOpen} onclose={() => (ui.searchOpen = false)} />

<style>
	/* Пошук на мобільному: та сама умова показу, що й у мобільного бургера —
	   інакше на настільному екрані було б дві кнопки пошуку поруч.
	   Специфічність `.header__burger.header__search-mobile` (два класи) свідомо
	   вища за базовий `.header__burger` (один клас): `.header__burger` нижче в
	   цьому файлі має `display: flex` БЕЗ медіа-запиту, і при рівній
	   специфічності виграє те, що стоїть пізніше в CSS — правило порядку тут не
	   допоможе, бо базове оголошення в HeaderSection.svelte:1022. */
	.header__burger.header__search-mobile {
		display: none;
	}

	@media (max-width: 1024px) {
		.header__burger.header__search-mobile {
			display: inline-flex;
			align-items: center;
			justify-content: center;
		}
		.header__search-tooltip {
			display: none;
		}
	}

	.header__burger.header__burger--desktop {
		position: relative;
	}

	.header__search-tooltip {
		position: absolute;
		top: calc(100% + 10px);
		left: 50%;
		transform: translateX(-50%) translateY(-4px);
		width: max-content;
		padding: 0.35rem 0.7rem;
		border-radius: var(--radius-sm, 8px);
		background: var(--bg-card);
		border: var(--hairline-width, 1px) solid var(--border-main);
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18);
		color: var(--text-title);
		font-family: var(--font-body);
		font-size: 0.78rem;
		font-weight: 600;
		line-height: 1.35;
		white-space: pre;
		text-align: center;
		pointer-events: none;
		opacity: 0;
		visibility: hidden;
		transition: opacity 0.15s ease, transform 0.15s ease, visibility 0.15s ease;
		z-index: 70;
	}

	.header__search-tooltip::before {
		content: '';
		position: absolute;
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		border: 5px solid transparent;
		border-bottom-color: var(--border-main);
	}

	.header__search-tooltip::after {
		content: '';
		position: absolute;
		bottom: 100%;
		left: 50%;
		transform: translateX(-50%);
		border: 4px solid transparent;
		border-bottom-color: var(--bg-card);
	}

	.header__burger--desktop:hover .header__search-tooltip,
	.header__burger--desktop:focus-visible .header__search-tooltip {
		opacity: 1;
		visibility: visible;
		transform: translateX(-50%) translateY(0);
	}

	.skip-link {
		position: absolute;
		top: -100%;
		left: var(--space-md);
		background: var(--text-title);
		/* Тло тут — колір ТЕКСТУ (--text-title / --text-main), а такі токени
		   різняться між темами до протилежного: у світлій це темно-синій, у
		   темній — майже білий. Тому текст на них не може бути ні білим, ні
		   navy-900 — жодне не проходить в обох. `--bg-card` є інверсією до
		   текстових токенів у кожній темі, тож дає ≥5.4:1 у всіх чотирьох. */
		color: var(--bg-card);
		padding: var(--space-sm) var(--space-md);
		border-radius: var(--radius-sm);
		z-index: 200;
		font-size: 0.875rem;
		font-weight: 700;
		text-decoration: none;
		transition: top var(--transition-fast);
	}

	.skip-link:focus {
		top: var(--space-sm);
	}

	.header {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: var(--z-header);
		display: flex;
		flex-direction: column;
		align-items: stretch;
		padding: 0;
		transition:
			all var(--transition-base),
			z-index 0s;
		pointer-events: none; /* Allow clicking through to content */
	}

	.header.menu-open {
		z-index: var(--z-header-menu);
		pointer-events: auto; /* Re-enable for mobile overlay */
	}

	.header__inner {
		position: relative;
		width: 100%;
		display: grid;
		grid-template-columns: clamp(180px, 18vw, 240px) 1fr;
		align-items: center;
		height: calc(var(--header-height, 72px) + 16px);
		transition: height var(--transition-base);
		pointer-events: none;
	}

	.scrolled .header__inner {
		height: var(--header-height, 72px);
	}

	.header__logo-area {
		position: relative;
		z-index: 300;
		transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1);
		transform-origin: center left;
		transform: scale(1.3) translateY(20px);
		margin-left: 35px;
		pointer-events: auto;
		height: var(--header-height, 72px);
		display: flex;
		align-items: center;
	}

	.header__logo-area:hover {
		transform: scale(1.35) translateY(20px);
	}

	.header__logo-link {
		display: block;
		line-height: 0;
		/*
		 * Натискання ловить сам знак, а не коробка навколо нього — див. докблок
		 * у `LogoIcon`. Тут те саме й на посиланні: воно обгортає ту саму
		 * коробку, тож без цього рядка перехоплювало б кліки нижче знака.
		 * Подія від знака сюди спливає, тож перехід на головну працює.
		 */
		pointer-events: none;
	}

	.scrolled .header__logo-area {
		transform: scale(1) translateY(25px);
		margin-top: 0;
		margin-bottom: 0;
		margin-left: 20px;
	}

	@keyframes fadeInDown {
		from {
			opacity: 0;
			transform: translateY(-30px);
		}
		to {
			opacity: 1;
		}
	}

	.header__bar {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: clamp(0.75rem, 3vw, var(--space-xl));
		width: 100%;
		padding: 8px var(--space-xl);
		transition: all var(--transition-base);
		position: relative;
		animation: fadeInDown 0.8s ease-out backwards;
		pointer-events: auto;
	}

	.header__bar::before {
		content: "";
		position: absolute;
		inset: 0;
		z-index: -1;
	}

	.header__desktop-nav-group {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: clamp(1rem, 4vw, var(--space-xl));
		flex: 1;
		margin-right: 0;
		min-width: 0;
	}

	.scrolled .header__bar {
		padding-top: var(--space-md);
		padding-bottom: var(--space-md);
	}

	.header__nav {
		flex: 1;
		min-width: 0;
		display: flex;
		justify-content: center;
	}

	.header__nav-list {
		display: flex;
		align-items: center;
		gap: 16px;
		justify-content: center;
		width: 100%;
	}

	/* Ghost list for measurements */
	.header__nav-list--ghost {
		position: absolute;
		top: 0;
		left: 0;
		visibility: hidden;
		pointer-events: none;
		z-index: -100;
		width: 100%;
		white-space: nowrap;
	}

	.header__nav-item--hidden {
		display: none;
	}

	.header__nav-item--ghost {
		display: inline-block;
		flex-shrink: 0;
	}

	.header__nav-link {
		font-family: var(--font-heading);
		font-size: 0.85rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--header-nav-link);
		padding: var(--space-xs) var(--space-md);
		border-radius: var(--radius-sm);
		transition: color var(--transition-fast);
		position: relative;
		white-space: nowrap;
	}

	.header__nav-link:hover,
	.header__nav-link.active {
		color: var(--header-nav-active);
	}

	.header__nav-link.active::after {
		content: "";
		position: absolute;
		bottom: -2px;
		left: var(--space-md);
		right: var(--space-md);
		height: 2px;
		background: var(--accent-primary);
		border-radius: 1px;
	}

	.header__nav-manager {
		position: relative;
		flex-shrink: 0;
	}

	.header__nav-dropdown {
		position: absolute;
		top: calc(100% + 25px);
		right: 0;
		width: 280px;
	}

	.header__nav-dropdown-group {
		display: flex;
		flex-direction: column;
		gap: var(--space-xs);
	}

	.header__nav-dropdown-label {
		margin-bottom: 2px;
	}

	.header__nav-dropdown-list {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.header__nav-dropdown-link {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		width: 100%;
		padding: var(--space-xs) var(--space-sm);
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--text-title);
		border-radius: var(--radius-sm);
		transition: all var(--transition-fast);
		background: none;
		border: none;
		cursor: pointer;
		font-family: inherit;
		text-transform: none;
	}

	:global(.dark-theme) .header__nav-dropdown-link {
		color: var(--color-dark-text);
	}

	.header__nav-dropdown-link:hover,
	.header__nav-dropdown-link.active {
		background: var(--color-ice-blue);
		/* --accent-text, не --accent-primary: тло світле, і сам акцент дав би 2.16:1. */
		color: var(--accent-text);
		padding-left: var(--space-md);
	}

	:global(.dark-theme) .header__nav-dropdown-link:hover {
		background: rgba(255, 255, 255, 0.05);
	}

	.header__nav-dropdown-cta {
		background: var(--accent-primary);
		/* --text-on-accent, а не --color-white: тло тут фірмовий блакитний
		   #00b5ec, і білий на ньому дає 2.38:1 при потрібних 4.5:1 (виміряно).
		   Саме через це в темах і з'явився --text-on-accent — див. коментар у
		   light.css. У жовтих темах він теж білий, тож там нічого не змінюється. */
		color: var(--text-on-accent) !important;
		justify-content: center;
		text-align: center;
		margin-bottom: var(--space-xs);
	}

	.header__nav-dropdown-divider {
		height: 1px;
		background: rgba(0, 0, 0, 0.05);
		margin: 2px 0;
	}

	:global(.dark-theme) .header__nav-dropdown-divider {
		background: rgba(255, 255, 255, 0.1);
	}

	.header__settings {
		position: relative;
		margin-left: var(--space-sm);
		flex-shrink: 0;
	}

	.header__settings-btn {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-title);
		transition: all var(--transition-base);
		background: var(--color-ice-blue);
		border: none;
		cursor: pointer;
	}

	:global(.dark-theme) .header__settings-btn {
		background: rgba(255, 255, 255, 0.1);
		color: var(--color-dark-text);
	}

	.header__settings.open .header__settings-btn {
		background: var(--color-sky-blue);
		transform: rotate(45deg);
	}

	.header__settings-popover {
		position: absolute;
		top: 100%;
		right: 0;
		padding-top: 25px;
		display: flex;
		flex-direction: column;
		gap: var(--space-md);

		/* Прокрутка мусить бути саме ТУТ, а не в кожній групі всередині.
		 *
		 * Попов містить ДВА окремі блоки — мову з темою і налаштування нижче, —
		 * і за екран вилазить їхня спільна висота. Обмеження на кожному блоці
		 * окремо дало б дві незалежні смуги замість однієї спільної, а нижній
		 * блок усе одно лишався б за краєм.
		 *
		 * Висота рахується від того, що насправді зайнято: попов починається під
		 * шапкою (`--header-height` плюс власний `padding-top`), а знизу лишає
		 * запас на відступ. Попереднє «мінус 6rem» не враховувало власного
		 * зсуву попова, тож він доходив рівно до низу екрана — і нижній пункт
		 * усе одно лишався зрізаним, попри наявну прокрутку.
		 *
		 * 100dvh, а не vh: на мобільних панель браузера з’їдає частину екрана. */
		/* Ширина — тут, бо саме попов її й роздає дітям (правило нижче). Доти
		   вона бралася від найширшої картки, тобто залежала від того, яка з
		   двох випадково більша. */
		width: 262px;
		box-sizing: border-box;
		--popover-reserve: calc(var(--header-height, 72px) + 25px + 1.5rem);
		max-height: calc(100dvh - var(--popover-reserve));
		overflow-y: auto;
		/* Щоб тінь групи не зрізалася об край області прокрутки. */
		padding-right: 2px;
	}

	/* Усередині попова власна прокрутка групам не потрібна: вона одна на всіх,
	   інакше вийшли б вкладені смуги. */
	.header__settings-popover :global(.dropdown-menu-unified) {
		max-height: none;
		overflow-y: visible;
		/*
		 * ШИРИНУ ЗАДАЄ ПОПОВ, А НЕ КОЖНА КАРТКА ОКРЕМО.
		 *
		 * Доти обидві мали власне число: 220px у мови з темою і 260px у
		 * налаштувань нижче. Звіряти їх не було кому, і на екрані це виглядало
		 * як два накладені меню — нижня картка ширша на 40px, вилазить праворуч
		 * і накриває кут верхньої. Заміряно: 916…1136 проти 916…1176.
		 *
		 * Дві картки — це намір (мова з темою окремо від решти), а різна
		 * ширина — ні.
		 */
		width: 100%;
	}

	/* Підвал приклеєний до низу лише тут — саме він і накривав нижні пункти. */
	@media (min-width: 1025px) {
		.header__settings-popover {
			--popover-reserve: calc(
				var(--header-height, 72px) + 25px + var(--footer-height, 80px) +
					1.5rem
			);
		}
	}

	.header__cta {
		font-size: 0.8rem;
		padding: 0.6rem 1.5rem;
		transition: all var(--transition-base);
		flex-shrink: 0;
		color: var(--header-nav-active) !important;
		border-color: var(--header-nav-active) !important;
		text-transform: none;
	}

	.header__cta:hover {
		transform: scale(1.03);
		background: var(--header-nav-active) !important;
		/* НЕ --text-on-accent: тло тут --header-nav-active, а не
		   --accent-primary, і в світлій темі це давало #00242F на #003646.
		   Значення по темах — у файлах тем. */
		color: var(--text-on-nav-active) !important;
	}

	.header__burger {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-title);
		background: var(--color-ice-blue);
		transition: all var(--transition-base);
		border: none;
		cursor: pointer;
	}

	.header__burger--mobile {
		display: none;
		padding: 0 1.2rem;
		width: auto;
		border-radius: var(--radius-full);
		background: var(--color-surface);
		box-shadow: 0 4px 15px rgba(0, 0, 0, 0.08);
		flex-shrink: 0;
	}

	:global(.dark-theme) .header__burger--mobile {
		background: var(--color-dark-card);
		color: var(--color-dark-text);
	}

	.header__burger-text {
		font-family: var(--font-heading);
		font-weight: 800;
		font-size: 0.85rem;
		letter-spacing: 0.05em;
		margin-right: 0.5rem;
	}

	.header__mobile-overlay {
		position: fixed;
		inset: 0;
		z-index: 9500;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-start;
		background: transparent;
	}

	.header__mobile-backdrop {
		position: fixed;
		inset: 0;
		z-index: 9400;
		background: color-mix(in srgb, var(--color-surface), transparent 50%);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
	}

	:global(.dark-theme) .header__mobile-backdrop {
		background: color-mix(in srgb, var(--color-surface), transparent 50%);
	}

	.header__mobile-controls {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: var(--space-xl) var(--space-xl) var(--space-lg);
		position: relative;
		z-index: 9550;
	}

	.header__mobile-controls .header__settings {
		margin-left: 0;
	}

	.header__settings-backdrop-mobile {
		position: fixed;
		inset: 0;
		z-index: 9600;
		background: color-mix(in srgb, var(--color-surface), transparent 80%);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
	}

	:global(.dark-theme) .header__settings-backdrop-mobile {
		background: color-mix(in srgb, var(--color-surface), transparent 85%);
	}

	.header__settings-popover--mobile {
		position: fixed;
		top: 0;
		bottom: 0;
		left: 0;
		right: 0;
		margin: auto;
		height: fit-content;
		max-height: calc(100dvh - 3rem);
		width: 90%;
		max-width: 320px;
		padding: var(--space-md) 0 var(--space-md) var(--space-md);
		z-index: 9700;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		background: var(--color-surface);
		border: var(--hairline-width) solid var(--color-border);
		border-radius: var(--radius-xl);
		box-shadow: 0 16px 48px rgba(0, 0, 0, 0.3);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		overflow: hidden;
	}

	:global(.dark-theme) .header__settings-popover--mobile {
		background: color-mix(
			in srgb,
			var(--color-dark-card, #1c1c1e),
			transparent 10%
		);
		border-color: rgba(255, 255, 255, 0.12);
	}

	.header__settings-mobile-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding-bottom: var(--space-xs);
		padding-right: var(--space-md);
		border-bottom: 1px solid var(--color-border);
		flex-shrink: 0;
	}

	.header__settings-mobile-title {
		font-size: 1.1rem;
		font-weight: 700;
		color: var(--text-title);
		letter-spacing: -0.01em;
	}

	:global(.dark-theme) .header__settings-mobile-title {
		color: var(--color-dark-text);
	}

	.header__settings-mobile-body {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		position: relative;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		padding: var(--space-xs) 18px var(--space-xs) 0;
	}

	.header__settings-popover--mobile :global(.dropdown-menu-unified) {
		box-shadow: none;
		border: none;
		background: transparent;
		padding: 0;
	}

	.header__mobile-close {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--text-title);
		background: var(--color-ice-blue);
		border: none;
		cursor: pointer;
	}

	.header__mobile-close--settings {
		width: 36px;
		height: 36px;
		align-self: center;
		margin-bottom: 0;
	}

	:global(.dark-theme) .header__mobile-close {
		background: rgba(255, 255, 255, 0.1);
		color: var(--color-dark-text);
	}

	.header__mobile-nav-wrapper {
		position: relative;
		width: 100%;
		flex: 1;
		min-height: 0; /* Важливо для flex-контейнерів */
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.header__mobile-nav {
		width: 100%;
		height: 100%;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		padding: 0 0 var(--space-2xl);
		position: relative;
		z-index: 1;
	}

	.header__mobile-scroll-hint {
		position: absolute;
		left: 0;
		right: 0;
		height: 80px;
		pointer-events: none;
		z-index: 10;
		opacity: 0;
		transition: opacity 0.3s ease;
	}

	.header__mobile-scroll-hint.visible {
		opacity: 1;
	}

	.header__mobile-scroll-hint--top {
		top: 0;
		background: linear-gradient(
			to bottom,
			var(--color-surface) 0%,
			transparent 100%
		);
	}

	.header__mobile-scroll-hint--bottom {
		bottom: 0;
		background: linear-gradient(
			to top,
			var(--color-surface) 0%,
			transparent 100%
		);
	}

	.header__mobile-container {
		width: 100%;
		max-width: 500px;
		margin: 0 auto;
	}

	.header__mobile-list {
		display: flex;
		flex-direction: column;
		gap: var(--space-lg);
		list-style: none;
		padding: 0;
		width: 100%;
	}

	.header__mobile-group {
		display: flex;
		flex-direction: column;
		gap: var(--space-lg);
		align-items: center;
		padding: var(--space-xl) var(--space-lg);
		background: linear-gradient(
			135deg,
			color-mix(in srgb, var(--color-surface), transparent 30%),
			color-mix(in srgb, var(--color-surface), transparent 15%)
		);
		border-radius: var(--radius-2xl);
		width: 100%;
		border-top: 1px solid rgba(255, 255, 255, 0.4);
		border-left: 1px solid rgba(255, 255, 255, 0.2);
		border-right: 1px solid rgba(255, 255, 255, 0.1);
		border-bottom: 1px solid rgba(255, 255, 255, 0.1);
		box-shadow:
			0 20px 40px -15px rgba(0, 0, 0, 0.1),
			inset 0 0 20px rgba(255, 255, 255, 0.1);
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		transition:
			transform var(--transition-base),
			box-shadow var(--transition-base);
	}

	:global(.dark-theme) .header__mobile-group {
		background: linear-gradient(
			135deg,
			color-mix(in srgb, var(--color-surface), transparent 50%),
			color-mix(in srgb, var(--color-surface), transparent 35%)
		);
		border-top: 1px solid rgba(255, 255, 255, 0.1);
		border-left: 1px solid rgba(255, 255, 255, 0.05);
		border-right: 1px solid rgba(255, 255, 255, 0.02);
		border-bottom: 1px solid rgba(255, 255, 255, 0.02);
		box-shadow:
			0 25px 50px -12px rgba(0, 0, 0, 0.5),
			inset 0 0 30px rgba(255, 255, 255, 0.02);
	}

	.header__mobile-group-title {
		font-family: var(--font-heading);
		font-size: 0.75rem;
		font-weight: 800;
		text-transform: uppercase;
		letter-spacing: 0.15em;
		color: var(--color-text-primary);
		opacity: 0.5;
		margin-bottom: var(--space-xs);
	}

	.header__mobile-sublist {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-xs);
		list-style: none;
		padding: 0;
		width: 100%;
	}

	.header__mobile-subitem {
		width: 100%;
		display: flex;
		justify-content: center;
	}

	.header__mobile-link {
		font-family: var(--font-heading);
		font-size: 1.15rem;
		font-weight: 700;
		color: var(--text-title);
		transition: all var(--transition-fast);
		text-align: center;
		display: block;
		padding: 0.7rem 1.5rem;
		border-radius: var(--radius-lg);
		width: 100%;
		max-width: 280px;
	}

	:global(.dark-theme) .header__mobile-link {
		color: var(--color-dark-text);
	}

	.header__mobile-link:hover {
		background: color-mix(in srgb, var(--accent-primary), transparent 92%);
		color: var(--accent-primary);
	}

	.header__mobile-link.active {
		background: color-mix(in srgb, var(--accent-primary), transparent 85%);
		color: var(--accent-primary);
		box-shadow: inset 0 0 0 1px
			color-mix(in srgb, var(--accent-primary), transparent 80%);
	}

	:global(.dark-theme) .header__mobile-link.active {
		background: color-mix(in srgb, var(--accent-primary), transparent 80%);
		color: var(--color-white);
	}

	.header__mobile-cta-item {
		display: flex;
		justify-content: center;
		width: 100%;
		margin-bottom: var(--space-sm);
	}

	.header__mobile-cta {
		font-family: var(--font-heading);
		font-size: 1.1rem;
		font-weight: 700;
		text-align: center;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		padding: 0.65rem 2rem;
		border-radius: var(--radius-full);
		border: 1.5px solid var(--header-nav-active) !important;
		background: transparent !important;
		color: var(--header-nav-active) !important;
		max-width: 280px;
		width: 100%;
		text-decoration: none;
		box-shadow: none;
		transition: all var(--transition-fast);
	}

	.header__mobile-cta:hover {
		background: var(--header-nav-active) !important;
		color: var(--text-on-nav-active) !important;
		border-color: var(--header-nav-active) !important;
		transform: scale(1.03);
	}

	.header__mobile-cta.active {
		background: var(--header-nav-active) !important;
		color: var(--text-on-nav-active) !important;
		border-color: var(--header-nav-active) !important;
		box-shadow: 0 4px 15px rgba(33, 150, 186, 0.3);
	}

	/* Responsive */
	@media (max-width: 1024px) {
		.header__inner {
			grid-template-columns: clamp(180px, 30vw, 220px) 1fr;
			padding: 0 var(--space-lg);
		}

		.header__logo-area {
			margin-left: 0;
			transform: scale(1.6) translateY(40px);
			height: 60px;
		}

		.header__logo-area:hover {
			transform: scale(1.65) translateY(50px);
		}

		.scrolled .header__logo-area {
			transform: scale(1.35) translateY(40px);
			margin-left: 0;
		}

		.header__logo-area :global(.logo-svg) {
			width: 90px;
			height: 90px;
		}

		.header__bar {
			padding: 0;
			justify-content: flex-end;
		}

		.header__desktop-nav-group {
			display: none;
		}

		.header__burger--mobile {
			display: flex;
		}
	}

	@media (max-width: 480px) {
		.header__inner {
			grid-template-columns: 140px 1fr;
			padding: 0 var(--space-md);
		}

		.header__logo-area {
			transform: scale(1.4) translateY(40px);
		}

		.scrolled .header__logo-area {
			transform: scale(1.1) translateY(45px);
		}

		.header__logo-area :global(.logo-svg) {
			width: 95px;
			height: 95px;
		}

		.header__burger--mobile {
			padding: 0 0.8rem;
		}
	}
</style>
