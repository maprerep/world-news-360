const V = 'wn360-horaria-2', BASE = ['/', '/app.js', '/modo.js', '/manifest.webmanifest', '/icone-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(BASE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || (u.pathname.startsWith('/api/') && u.pathname !== '/api/noticias')) return;
  const alvo = e.request.mode === 'navigate' ? '/' : e.request; // rede primeiro; sem internet, a última cópia
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(alvo, c))); } return r; }).catch(async () => (await caches.match(alvo)) || Response.error()));
});
self.addEventListener('push', e => {
  let n = {}; try { n = e.data.json().notification || {}; } catch { }
  const urgente = !!n.data?.urgente;
  e.waitUntil(Promise.all([
    self.registration.showNotification(n.title || 'World News 360', { body: n.body || 'Há notícias novas.', icon: '/icone-192.png', badge: '/emblema.png', lang: 'pt', tag: n.tag || 'noticia', renotify: true, silent: false, requireInteraction: urgente, image: n.data?.imagem, vibrate: urgente ? [300, 120, 300, 120, 500] : [200], data: { ir: n.navigate || '/' } }),
    urgente && self.clients.matchAll({ type: 'window' }).then(c => c.forEach(x => x.postMessage({ tipo: 'aviso' }))),
  ]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); let ir = '/'; try { const u = new URL(e.notification.data?.ir || '/', location.origin); if (u.origin === location.origin) ir = u.href; } catch { }
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async c => { const w = c[0]; if (w) { w.postMessage({ tipo: 'ir', hash: new URL(ir, location.origin).hash }); return w.focus(); } return self.clients.openWindow(ir); }));
});
