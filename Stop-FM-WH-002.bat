@echo off
chcp 65001 >nul
echo กำลังปิดระบบใบเบิกวัตถุดิบ FM-WH-002 บนพอร์ต 3000...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /F /PID %%a >nul 2>&1
)
echo ปิดระบบเรียบร้อยแล้ว
pause
