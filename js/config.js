// ================================================================
//  ตั้งค่า Firebase
//  - ปล่อยเป็น null  = โหมดทดลอง เก็บข้อมูลในเครื่องนี้เท่านั้น
//  - วางค่าจาก Firebase Console = โหมดคลาวด์ ซิงก์ทุกเครื่อง
//  (ดูขั้นตอนใน README.md)
// ================================================================

window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyDbIMWCKIAqv9dI9lYejvZJgIEXkNRUVZE",
  authDomain: "ma3-pnl.firebaseapp.com",
  projectId: "ma3-pnl",
  storageBucket: "ma3-pnl.firebasestorage.app",
  messagingSenderId: "807050300976",
  appId: "1:807050300976:web:0640780cc0bb422cf2e7f5"
};

/* ตัวอย่าง (ลบ null ด้านบน แล้ววางของจริงแทน):
window.FIREBASE_CONFIG = {
  apiKey: "AIza...",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef"
};
*/
