@echo off
chcp 65001 >nul
title ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002 (Offline Portable)
cd /d "%~dp0"

echo ============================================================
echo   ระบบใบเบิกวัตถุดิบทางตรง FM-WH-002 Rev.03 (Offline Mode)
echo ============================================================
echo.

set "NODE_BIN="
if exist "%~dp0runtime\node.exe" (
  set "NODE_BIN=%~dp0runtime\node.exe"
) else (
  for /f "delims=" %%i in ('where node 2^>nul') do (
    if not defined NODE_BIN set "NODE_BIN=%%i"
  )
)

if not defined NODE_BIN (
  echo [!] ไม่พบไฟล์ runtime\node.exe และไม่พบ Node.js ในเครื่อง
  echo.
  echo วิธีแก้ไข ^(ไม่ต้องติดตั้งโปรแกรม Node.js ลงเครื่อง^):
  echo   1. ดาวน์โหลด Node.js v22 ^(Windows Binary .zip^) จาก https://nodejs.org
  echo   2. แตกไฟล์แล้วคัดลอกเฉพาะไฟล์ node.exe มาวางไว้ที่:
  echo      %~dp0runtime\node.exe
  echo   3. ดับเบิลคลิกไฟล์ Start-FM-WH-002.bat นี้อีกครั้ง
  echo.
  pause
  exit /b 1
)

if not exist "%~dp0.env" (
  if exist "%~dp0.env.example" (
    copy /y "%~dp0.env.example" "%~dp0.env" >nul
  )
)

set "NODE_ENV=production"
if not defined PORT set "PORT=3000"
set "SERVER_DATA_PATH=%~dp0office_server_data"
if exist "V:\7. DATA raw material\RM\server" (
  set "SERVER_DATA_PATH=V:\7. DATA raw material\RM\server\office_server_data"
)

if exist "%~dp0dist-server\server.cjs" if exist "%~dp0dist\index.html" (
  echo [*] กำลังเปิดระบบจากแพ็กเกจพร้อมใช้งาน ^(Portable Mode^)...
  echo [*] โฟลเดอร์เก็บข้อมูล: %SERVER_DATA_PATH%
  echo [*] เปิดเบราว์เซอร์ที่: http://localhost:%PORT%
  echo [*] กด Ctrl+C หรือปิดหน้าต่างนี้เมื่อต้องการหยุดระบบ
  echo.
  start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
  "%NODE_BIN%" "%~dp0dist-server\server.cjs"
  goto :end
)

if exist "%~dp0node_modules" if exist "%~dp0dist\index.html" (
  echo [*] กำลังเปิดระบบผ่าน server.ts ^(Production Mode^)...
  start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
  "%NODE_BIN%" "%~dp0server.ts"
  goto :end
)

echo [!] ยังไม่พบไฟล์ Build สำหรับโหมด Portable ^(dist-server\server.cjs และ dist\^)
echo     หากเครื่องนี้มี npm สามารถรันคำสั่ง: npm install ^&^& npm run build:portable
echo.
pause

:end
