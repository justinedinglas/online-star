export const firebaseConfig = {
  apiKey: "AIzaSyApUiAkhI5fyLam25y0nMNw7gofp_Xz7VM",
  authDomain: "online-star.firebaseapp.com",
  projectId: "online-star",
  storageBucket: "online-star.firebasestorage.app",
  messagingSenderId: "367498653498",
  appId: "1:367498653498:web:eef66d0ace10a16f75ea03",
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
