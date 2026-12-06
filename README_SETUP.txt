CAMPUSBITE - SMART CAMPUS CANTEEN PRE-BOOKING SYSTEM
=====================================================

TECH STACK
- Backend: Python + Flask
- Database: SQLite (campusbite.db, auto-initialized on startup)
- Frontend: HTML5, CSS3, JavaScript
- Analytics & Charts: Chart.js
- QR Code Generation: Python qrcode + Pillow
- API Testing: Postman collection included (CampusBite_Postman_Collection.json)

INCLUDED PORTALS & ROLES
- Student Portal: Register & sign in with Mail ID, browse menu, manage cart, pre-book 15-minute slots, download verified QR pickup pass, track 5-stage live order status.
- Staff Portal: Register & sign in with Mail ID, pre-book meals and track orders across campus break slots.
- Admin Portal: Dedicated Admin login, Chart.js analytics dashboard, order management with QR pass verification, food/category CRUD + image upload, live crowd/queue control, and UPI & Razorpay payment setup.

ONLINE UPI PAYMENTS SETUP
1. Direct UPI QR & App Intent (GPay / PhonePe / Paytm / BHIM):
   - Sign in as Admin -> open "UPI & payments" (/admin/payments).
   - Enter your real Merchant UPI ID (VPA, e.g., yourname@okicici) and Merchant Name, then save.
   - Customers choosing "UPI Payment" at checkout get a scannable dynamic UPI QR code (with exact amount & transaction ref), a mobile upi://pay deep link, and a 12-digit UTR submission box.
2. Optional Instant Gateway (Razorpay UPI):
   - Add your Razorpay Key ID & Key Secret in Admin -> "UPI & payments" (or via RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET env vars) for automated Razorpay UPI checkout and HMAC-SHA256 verification.

DEFAULT ADMIN CREDENTIALS (SEEDED ON FIRST RUN)
- Mail ID: admin@campusbite.edu
- Password: Admin@123
(You can override these via environment variables CAMPUSBITE_ADMIN_EMAIL and CAMPUSBITE_ADMIN_PASSWORD before first run.)

RUN ON WINDOWS / VS CODE
1. Open this CampusBite folder in VS Code.
2. Open Terminal > New Terminal.
3. Activate the virtual environment (or create one if needed):
   .\venv\Scripts\Activate.ps1
   If PowerShell blocks activation, run:
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
4. Install dependencies (if using a new venv):
   python -m pip install -r requirements.txt
5. Start Flask:
   python app.py
6. Open http://127.0.0.1:5000 in Google Chrome or Microsoft Edge.

API TESTING WITH POSTMAN
Import CampusBite_Postman_Collection.json into Postman to test authentication, menu, cart, orders, QR code generation, crowd status, and admin analytics endpoints.
