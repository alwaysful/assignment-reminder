@echo off
chcp 65001 >nul
title 과제 폭탄 - APK 만들기
cd /d "%~dp0"
echo.
echo  ==========================================
echo    과제 폭탄 - 폰에 설치할 APK 만들기
echo  ==========================================
echo.
where node >nul 2>&1
if errorlevel 1 (
  echo [!] Node.js 가 없어요. https://nodejs.org 에서 LTS 를 설치한 뒤 다시 실행해 주세요.
  start https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules (
  echo [1/3] 필요한 파일 설치 중... ^(처음 한 번, 몇 분 걸려요^)
  call npm install
  if errorlevel 1 ( echo [!] npm install 실패 & pause & exit /b 1 )
) else (
  echo [1/3] 설치 확인 완료
)
echo.
echo [2/3] Expo 계정 확인 ^(없으면 https://expo.dev 에서 무료 가입^)
call npx --yes eas-cli@latest whoami >nul 2>&1
if errorlevel 1 call npx --yes eas-cli@latest login
echo.
echo [3/3] 클라우드에서 APK 빌드 시작 ^(10~20분^)
echo      질문이 나오면 그냥 Enter 또는 Y 를 누르세요.
echo.
call npx --yes eas-cli@latest build -p android --profile preview
echo.
echo  ------------------------------------------
echo   완료! 위에 나온 QR 코드를 폰 카메라로 찍거나
echo   링크를 폰에서 열어 APK 를 내려받아 설치하세요.
echo   ^(https://expo.dev 내 프로젝트 - Builds 에서도 받을 수 있어요^)
echo  ------------------------------------------
pause
