@echo off
chcp 65001 >nul
title 과제 폭탄 - 구글 플레이 업로드용 빌드
cd /d "%~dp0"
echo 구글 플레이에 올릴 .aab 파일을 만들어요. 올리기 전에 app.json 의 version, versionCode 를 올렸는지 확인하세요.
where node >nul 2>&1 || ( echo [!] Node.js 를 먼저 설치해 주세요: https://nodejs.org & pause & exit /b 1 )
if not exist node_modules call npm install
call npx --yes eas-cli@latest whoami >nul 2>&1
if errorlevel 1 call npx --yes eas-cli@latest login
call npx --yes eas-cli@latest build -p android --profile production
echo 완료! expo.dev 의 Builds 에서 .aab 를 받아 Play Console 에 업로드하세요.
pause
