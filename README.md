# Expense Tracker — HTML/CSS/JavaScript

A static, mobile-friendly personal expense tracker and installable Progressive Web App (PWA). It uses Firebase Authentication for Google sign-in and Cloud Firestore for optional cross-device sync. No React, build tools, Node.js, or custom server are required.

## Publish with GitHub Pages
1. Create a GitHub repository.
2. Extract this ZIP and upload **all contents** of this folder (ensure `index.html` is at the repository root).
3. Open repository **Settings → Pages**.
4. Select **Deploy from a branch**, choose `main` and `/(root)`, then save.
5. Wait for GitHub Pages to publish the site.

## Required one-time Firebase setup for Google sign-in and sync
Google sign-in and cloud sync are not active until you connect your own Firebase project. This is necessary because the app must use a Firebase project owned/controlled by you.

1. Open [Firebase Console](https://console.firebase.google.com/) and create a project.
2. In Project settings, add a **Web app** and copy its Firebase configuration object.
3. Open `firebase-config.js` and replace each `YOUR_...` placeholder with the matching value from your Firebase web app config. Do not add private service-account keys here. The web config is intended to be public; Firestore security rules protect each user's data.
4. In Firebase Console, open **Authentication → Sign-in method** and enable **Google**.
5. In **Authentication → Settings → Authorized domains**, add your exact GitHub Pages host, for example `yourname.github.io` (do not include `https://` or a path). Also keep `localhost` if you test locally.
6. Open **Firestore Database**, create a database, then open its **Rules** tab. Paste the contents of `firestore.rules` and publish.
7. Reload your published Expense Tracker and press **Sign in with Google**.

### What syncs
Transactions, budgets, savings goals, manually set total balance, and currency preference sync to the signed-in user's private Firestore document. Changes made on another signed-in device are listened for in real time. On the first sign-in, local records are merged with existing cloud records; the cloud copy wins when the same record ID exists. After that, the cloud account is the shared source of truth.

### Important data notes
- Use the same Google account on every device.
- Cloud sync requires an internet connection. The app can still display and save local data while signed out; those changes upload after sign-in.
- Keep regular CSV exports as backups.
- Never publish Firebase service-account credentials or private server keys.
- The included Firestore rules restrict reads and writes to the authenticated user's own data path. Do not replace them with public read/write rules.
- This app does not connect to banks or payment services.

## Install on your phone
- **Android / Chrome:** open your GitHub Pages URL → browser menu (⋮) → **Install app** or **Add to Home screen**.
- **iPhone / Safari:** open the URL in Safari → Share → **Add to Home Screen**.

## Features
- Dashboard with manually maintained total balance, monthly income/expenses, savings rate, cash-flow chart and spending breakdown
- Add, edit and delete transactions; search and filter
- Category budgets and savings goals
- Analytics and CSV export
- INR, USD, EUR and GBP display options
- Light/dark theme
- Google sign-in and per-user cloud sync (after Firebase setup)
- Responsive installable PWA and offline app shell

## Files
- `index.html`: app structure
- `styles.css`: design and responsive layout
- `app.js`: application logic and sync
- `firebase-config.js`: your Firebase web app configuration
- `firestore.rules`: per-user Firestore security rules
- `manifest.webmanifest`: PWA install metadata
- `service-worker.js`: offline caching
- `icons/`: app icons
