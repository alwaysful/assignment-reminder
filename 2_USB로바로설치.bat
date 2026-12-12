@echo off
chcp 65001 >nul
title 과제 폭탄 - USB로 바로 설치
cd /d "%~dp0"
echo 폰을 USB 로 연결하고 'USB 디버깅' 을 켜 주세요. ^(Android Studio 필요^)
where node >nul 2>&1 || ( echo [!] Node.js 를 먼저 설치해 주세요: https://nodejs.org & pause & exit /b 1 )
if not exist node_modules call npm install
call npx expo run:android
pause
