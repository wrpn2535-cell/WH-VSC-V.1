# คู่มือการนำระบบไปวางบน Server กลางของบริษัท (`V:\7. DATA raw material\RM\server`)

ระบบถูกตั้งค่าให้รองรับเส้นทาง **`V:\7. DATA raw material\RM\server`** และทำงานได้ทันทีโดยไม่ต้องติดตั้งโปรแกรมเพิ่มเติม:

## วิธีที่ 1: วางบน Web Server กลางของบริษัท (IIS / Apache / Nginx) — แนะนำ
1. ชี้เว็บไซต์ภายในของบริษัท (Virtual Directory / Site Root) มาที่โฟลเดอร์ **`V:\7. DATA raw material\RM\server`** (หรือคัดลอกไฟล์ทั้งหมดในโฟลเดอร์ `dist/` ไปวางในโฟลเดอร์เว็บแล้วเชื่อมข้อมูลไปที่ `V:\7. DATA raw material\RM\server`)
2. พนักงานทุกคนเปิดผ่าน Chrome / Edge ที่ลิงก์ภายในของบริษัทได้ทันทีโดยไม่ต้องติดตั้ง Node.js
3. เมื่อเปิดผ่าน HTTPS ระบบมีปุ่ม **คัดลอกเส้นทาง** และ **เลือกโฟลเดอร์เซิร์ฟเวอร์กลาง** (`V:\7. DATA raw material\RM\server`) เพื่อให้ทุกเครื่องอ่าน/เขียนไฟล์ฐานข้อมูลและไฟล์สำรองร่วมกันได้โดยตรง

## วิธีที่ 2: วางไฟล์เดียว `FM-WH-002-Offline.html` ใน `V:\7. DATA raw material\RM\server`
1. คัดลอกไฟล์ `FM-WH-002-Offline.html` ไปวางที่:
   `V:\7. DATA raw material\RM\server\FM-WH-002-Offline.html`
2. พนักงานสามารถเปิดใช้งานด้วย Chrome หรือ Microsoft Edge ได้ทันที พร้อมค้นหาวัตถุดิบ 845 รายการ พิมพ์ฟอร์ม FM-WH-002 (แบบยาว/สั้น) และส่งออก Excel (`.xlsx`) ได้ครบ 100%

## วิธีที่ 3: หากใช้งานโหมด Portable Node.js
- หากวางแพ็กเกจ Portable (`Start-FM-WH-002.bat` + `dist\` + `dist-server\` + `runtime\node.exe`) ระบบจะตรวจพบโฟลเดอร์ `V:\7. DATA raw material\RM\server` โดยอัตโนมัติ และบันทึกฐานข้อมูลทั้งหมดลงที่ `V:\7. DATA raw material\RM\server\office_server_data`
