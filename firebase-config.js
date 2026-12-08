// ============================================================
// PASTE YOUR FIREBASE CONFIG HERE
// ============================================================
// 1. Go to https://console.firebase.google.com/
// 2. Create a project (or use existing)
// 3. Add a Web app
// 4. Copy the firebaseConfig object and replace the values below
// 5. Enable Authentication > Email/Password
// 6. Create a Firestore database

const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
