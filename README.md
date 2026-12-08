# Disc Sample Tracker

A simple web app to track the number of samples processed on polishing/grinding discs.

## Features

- **Supported disc types**: 220, 600, 1200, Largo, DAC, DUR
- **Per-run input**: 1–6 samples
- **Cumulative tracking** until the disc is replaced/discarded
- **Start date** when the disc is opened
- **Daily run logging** with date, samples that day, and comments
- **Running total** of samples for the life of the disc
- **Comments** field for notes
- **Excel export** (.xlsx files that open directly in Excel)
- **Multi-device access** with one account (via Firebase Auth + Firestore)
- Works as a Progressive Web App (can be installed on phone/desktop)

## Quick Start (Local / GitHub Pages)

1. **Create a Firebase project** (free):
   - Go to [https://console.firebase.google.com/](https://console.firebase.google.com/)
   - Create a new project
   - Enable **Authentication** → Sign-in method → Email/Password
   - Create a **Firestore Database** (start in test mode for simplicity, then lock it down)
   - Go to Project Settings → Your apps → Add web app → Copy the `firebaseConfig` object

2. **Configure the app**:
   - Open `firebase-config.js`
   - Paste your `firebaseConfig` values

3. **Deploy / Run**:
   - For local testing: just open `index.html` in a browser (or use a simple static server)
   - For multi-device + permanent hosting: push this folder to a GitHub repository and enable **GitHub Pages** (Settings → Pages → Deploy from main branch / root or /docs)
   - Or deploy to Netlify / Vercel / Cloudflare Pages (drag & drop the folder)

4. **Create an account** in the app and start tracking discs.

## Data Model

- Each **Disc** has:
  - Type (220 / 600 / 1200 / Largo / DAC / DUR)
  - Start date
  - Status (active / discarded)
  - End date (when discarded)
  - Total samples
  - List of runs
  - Comments

- Each **Run** has:
  - Date
  - Number of samples (1–6)
  - Optional comment
  - Contributes to the disc total

## Security Note

After testing, update Firestore rules to only allow authenticated users to read/write their own data:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
    }
  }
}
```

## License

MIT – free to use and modify.
