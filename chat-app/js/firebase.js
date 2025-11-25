// Enhanced Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyADnEf86hwyA9zShMnl0FlGLuA4Y5YBMbA",
  authDomain: "admin-7d641.firebaseapp.com",
  databaseURL: "https://admin-7d641-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "admin-7d641",
  storageBucket: "admin-7d641.firebasestorage.app",
  messagingSenderId: "900778327004",
  appId: "1:900778327004:web:cdfe1d609753094e72ed19",
  measurementId: "G-FM2YWSRFGD"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

// Firebase Services
const auth = firebase.auth();
const db = firebase.database();

// Friend System Constants
const FRIEND_STATUS = {
  PENDING: 'pending',
  ACCEPTED: 'accepted', 
  BLOCKED: 'blocked'
};

// Server Types
const SERVER_TYPES = {
  PUBLIC: 'public',
  PRIVATE: 'private',
  DM: 'dm'
};

// Make auth and db globally available for login
window.auth = auth;
window.db = db;
window.FRIEND_STATUS = FRIEND_STATUS;
window.SERVER_TYPES = SERVER_TYPES;