// Firebase web app config (safe to publish; firestore.rules protects the data).
// js/app.js initializes Firebase itself, so don't add imports or initializeApp() here.
export const firebaseConfig = {
  apiKey: "AIzaSyDMG6mjvldTy3GDdl7_SlTO42nbcUSOe2s",
  authDomain: "kieras-blog.firebaseapp.com",
  projectId: "kieras-blog",
  storageBucket: "kieras-blog.firebasestorage.app",
  messagingSenderId: "98650811019",
  appId: "1:98650811019:web:937c61cd16151870d9c28e",
  measurementId: "G-LW6Q4YTVJY"
};

// The accounts allowed to post. Keep this list the SAME as the one in firestore.rules.
export const ADMIN_EMAILS = [
  "keirasuniga@gmail.com",
  "dinglasjustine@gmail.com",
];

// Shown until Keira changes them from "Edit bio" on the site.
export const SITE_DEFAULTS = {
  siteName: "Online Star",
  author: "Keira Suniga",
  tagline: "Writing about music, books, people, and the screen.",
};
