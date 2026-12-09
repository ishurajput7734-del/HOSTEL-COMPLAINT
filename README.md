# BEC HostelCare — Digital Hostel Complaint Management System

**Tagline:** Better Hostels. Better Student Life.  
**Institution:** B.V.V. Sangha's Basaveshwar Engineering College, Bagalkote, Karnataka

## Overview

BEC HostelCare is a privacy-first, full-stack hostel welfare and complaint resolution platform customized for Basaveshwar Engineering College, Bagalkote. It provides confidential complaint submission, server-side image validation and EXIF/GPS metadata stripping, unique server-generated reference numbers (`BEC-HC-YYYY-XXXXXX`), private complaint tracking, student verification, maintenance staff management, and hostel-scoped warden administration.

## Architecture & Security

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts.
- **Backend (`server.ts`):** Node.js + Express + Vite middleware (dev) / static `dist/` (production), Helmet security headers, express-rate-limit, Multer + Sharp image validation & EXIF/location stripping, cryptographic complaint reference generation (`crypto.randomBytes`), and Firebase Admin ID token verification.
- **Database & Auth:** Firebase Authentication (verified Google accounts) and Cloud Firestore (`firebase-applet-config.json`) governed by hardened `firestore.rules` (Eight Pillars RBAC & PII isolation).
- **Private Media Storage:** Evidence and resolution photos are stripped of EXIF/GPS metadata on the server, compressed to WebP, and stored as private Firestore `Bytes` documents inside `/complaints/{complaintId}/private_attachments/{attachmentId}` (readable exclusively by the submitting student and authorized hostel wardens). `storage.rules` is also included for optional GCS / Firebase Storage bucket usage.

## Running Locally in VS Code

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Environment variables:**
   Copy `.env.example` to `.env` and optionally configure `WARDEN_PORTAL_PASSCODE`, `EMAIL_WEBHOOK_URL`, or `SMS_PROVIDER_URL`.
3. **Start the development server (port 3000):**
   ```bash
   npm run dev
   ```
4. **Type-check & lint security rules:**
   ```bash
   npm run lint
   ```
5. **Production build & run:**
   ```bash
   npm run build
   npm start
   ```

## First Authorized Warden Setup Checklist

1. **Bootstrap Chief Warden:** The designated Chief Warden email configured in `src/data/officialHostels.ts` (`BOOTSTRAP_CHIEF_WARDEN_EMAIL`) and `firestore.rules` can sign in directly at **Warden Login**.
2. **First-Run Portal Security Key:** If `WARDEN_PORTAL_PASSCODE` is not set in environment secrets, the Chief Warden is prompted on first login to claim the initial portal security passcode (hashed via `scrypt` on the server).
3. **Sync Official BEC Hostels:** On first Chief Warden login, official BEC hostels (`Sir M. Visvesavaraya Block`, `Netaji Block`, `Malaprabha Ladies Hostel`, `PG Boys Hostel`) and verified institutional contacts are initialized in Firestore.
4. **Provision Block Wardens:** In **Warden Console → Settings**, the Chief Warden authorizes separate Boys' and Girls' Hostel Wardens by institutional email and assigns their specific hostel block IDs.
5. **Student Verification:** Wardens can add pre-approved student USNs/emails under **Student Management → Pre-Approved Resident Roster** for instant verification, or manually approve/suspend registered student accounts.
6. **External Email / SMS Notifications (Optional):** Configure `EMAIL_WEBHOOK_URL` / `EMAIL_WEBHOOK_API_KEY` and `SMS_PROVIDER_URL` / `SMS_PROVIDER_API_KEY` on the server. When unconfigured, in-app notifications remain active without fabricating external delivery claims.

## Institutional Disclaimer

Representative architectural illustrations are used in the public portal until official BEC institutional photographs are uploaded via **Warden Console → Hostel Management**. This platform does not claim formal college endorsement prior to institutional approval.
