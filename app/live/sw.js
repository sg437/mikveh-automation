/* עובד רקע של מרכז הנתונים (תיקיית live/ בלבד).
   בכוונה בלי מטמון ובלי טיפול בבקשות: הנתונים חיים (Firestore), והקבצים תמיד מהרשת.
   הוא קיים רק כדי שהעובד הכללי של האתר (app/sw.js, שמגיש קבצים מהמטמון) לא יתפוס את הדפים כאן –
   עובד רקע עם תחום (scope) צר יותר גובר עליו. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
