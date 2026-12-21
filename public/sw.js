// 收到提醒 → 問返 /api/due 寫通知內容
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let title = '柏熙交帶簿', body = '有嘢就快到期，入嚟睇下';
    try {
      const c = await caches.open('kt-pass');
      const r = await c.match('/__pass');
      const pass = r ? await r.text() : '';
      const d = await fetch('/api/due', { headers: { 'x-pass': pass } }).then((x) => x.json());
      if (d.msg) { title = 'Kaman：'; body = d.msg; }
      else if (d.late && d.late.length) { title = 'Kaman 嬲嬲：遲咗喇！'; body = d.late.slice(0, 3).map((t) => '「' + t + '」').join('、') + ' 已經過咗時限，快啲做！'; }
      else if (d.soon && d.soon.length) { title = '就快到期'; body = d.soon.slice(0, 3).map((t) => '「' + t + '」').join('、') + ' 2 個鐘內要做完'; }
      else { title = '通知測試'; body = '收到！而家分數 ' + d.score + ' 分'; }
    } catch (err) {}
    await self.registration.showNotification(title, { body, icon: '/assets/icon-192.png', badge: '/assets/icon-192.png', tag: 'kt' });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => (cs[0] ? cs[0].focus() : self.clients.openWindow('/'))));
});
self.addEventListener('fetch', () => {});
