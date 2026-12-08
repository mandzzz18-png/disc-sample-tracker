// ============================================================
// Firebase Configuration
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyCnoUugkpmKcjc39Y9z6DVIoN4LZexnkL0",
  authDomain: "disc-sample-tracker-83725.firebaseapp.com",
  projectId: "disc-sample-tracker-83725",
  storageBucket: "disc-sample-tracker-83725.firebasestorage.app",
  messagingSenderId: "882689469101",
  appId: "1:882689469101:web:7870d9a7c37cd588fd7424",
  measurementId: "G-XPRS5GR2WF"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();
