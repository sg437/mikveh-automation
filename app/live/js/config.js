/**
 * החיבור למסד הנתונים של האפליקציה (Firebase, פרויקט mikvaot-taharat).
 *
 * את הערכים לוקחים מ-Firebase Console ⇠ mikvaot-taharat ⇠ Project settings ⇠ Your apps ⇠ Web app
 * (אם אין עדיין Web app – "Add app" ⇠ סמל </>, שם: "מרכז הנתונים"; בלי Hosting).
 * אלה מזהים ציבוריים ולא סודות: ההגנה היא כללי האבטחה של Firestore – רק משתמש פעיל באפליקציה
 * (לא קבלן) רואה נתונים, בדיוק כמו באפליקציה עצמה.
 *
 * מצב הדגמה עם נתונים מדומים: ?demo=1 בכתובת (או כש-apiKey ריק).
 */
export const FIREBASE = {
  apiKey: "AIzaSyDnba4QHqMoiIDUUjDi8xeoRDWwqwG5vu8",
  authDomain: "mikvaot-taharat.firebaseapp.com",
  projectId: "mikvaot-taharat",
  storageBucket: "mikvaot-taharat.firebasestorage.app",
  messagingSenderId: "980893610237",
  appId: "1:980893610237:web:ce9baf065778d359870e94",
};

/** גרסת ה-SDK של Firebase שנטענת מה-CDN. */
export const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

/** כמה הודעות דיונים לטעון (האפליקציה מציגה 300 אחרונות; כאן יותר – בשביל הסטטיסטיקה). */
export const CHAT_LIMIT = 2000;
