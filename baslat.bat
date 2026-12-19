@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Ilk calistirma: paketler yukleniyor...
  call npm install
)
node server.js
pause
