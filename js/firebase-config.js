// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyApUiAkhI5fyLam25y0nMNw7gofp_Xz7VM",
  authDomain: "online-star.firebaseapp.com",
  projectId: "online-star",
  storageBucket: "online-star.firebasestorage.app",
  messagingSenderId: "367498653498",
  appId: "1:367498653498:web:eef66d0ace10a16f75ea03",
  measurementId: "G-H9WGC4ZJDE"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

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
