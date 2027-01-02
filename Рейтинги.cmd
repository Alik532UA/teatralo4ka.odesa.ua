@echo off
rem Рейтинги на тестових даних: подвійний натиск — і сайт відкритий у браузері.
chcp 65001 >nul
title Рейтинги - тестові дані
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
	echo Не знайдено Node.js. Встановіть його з https://nodejs.org і запустіть ще раз.
	pause
	exit /b 1
)

where java >nul 2>&1
if errorlevel 1 (
	echo Не знайдено Java, без неї емулятор бази не працює. Встановіть JDK 21 і запустіть ще раз.
	pause
	exit /b 1
)

if not exist node_modules (
	echo Перший запуск: ставлю залежності сайту, це кілька хвилин...
	call npm ci
	if errorlevel 1 goto fail
)
if not exist functions\node_modules (
	echo Перший запуск: ставлю залежності функцій...
	call npm ci --prefix functions
	if errorlevel 1 goto fail
)

node scripts\ratings\local-preview.mjs
if errorlevel 1 goto fail
exit /b 0

:fail
echo.
echo Не запустилося або зупинено, подробиці вище.
pause
exit /b 1
