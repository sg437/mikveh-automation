/* עובד רקע של מרכז הנתונים (תיקיית live/ בלבד).
   בלי מטמון משלו: כל קובץ נבדק מול השרת בכל טעינה (cache: "no-cache"), כך שאחרי "עדכון" תמיד מקבלים את הגרסה החדשה.
   הנתונים עצמם חיים (Firestore) ולא עוברים כאן.
   הוא גם מאפשר להתקין את מרכז הנתונים כאפליקציה, ומונע מהעובד הכללי של האתר (app/sw.js, שמגיש מהמטמון)
   לתפוס את הדפים כאן – עובד רקע עם תחום (scope) צר יותר גובר עליו. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return; // Firebase, מפות וכו' – כרגיל
  e.respondWith(req.mode === "navigate"
    ? fetch(req.url, {cache: "no-cache", credentials: "same-origin"}).catch(() => fetch(req))
    : fetch(req, {cache: "no-cache"}).catch(() => fetch(req)));
});
