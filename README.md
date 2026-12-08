# Bhimavaram Municipality — Ward No. 24 (Andhra Pradesh)
## Ward Data Management & Offline Face Scan Search System

A local-first web application built with **React + Vite + Tailwind CSS** and **Python FastAPI + SQLite + OpenCV (YuNet & SFace)**.

### Features
- **Live Face Scan & Match**: Real-time webcam capture (manual or auto-scan every 2.5s) and photo upload matching against locally stored 128-D SFace embeddings.
- **Ward Directory & Search**: Search residents by name, Telugu name, Door No., street, phone number, or Voter EPIC ID; filter by gender, booth number, or face enrollment status.
- **Households & Welfare Schemes**: Grouped household cards by Door No. with Ration Card details, AP Welfare Schemes, and linked family members.
- **Bulk Import & Export**: Import resident/voter rolls from `.csv` or `.xlsx` files, download a sample CSV template, and export filtered records to `.csv` or `.xlsx`.
- **100% Local & Offline**: All resident records, photos, and face embeddings are stored locally in `backend/ward_data.db` and `backend/uploads/photos/`.

### Quick Start
Run both the backend (`http://127.0.0.1:8000`) and frontend (`http://localhost:5173`) together:
```bash
./start.sh
```
Then open **http://localhost:5173** in your browser.

