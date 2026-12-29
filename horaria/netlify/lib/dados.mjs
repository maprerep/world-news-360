import { getStore } from '@netlify/blobs';
import * as webpush from 'web-push';
export const loja = () => getStore({ name: 'world-news-360', consistency: 'strong' });
export async function chaves(s) {
  const ler = () => s.get('vapid', { type: 'json' });
  let k = await ler();
  if (!k) { await s.setJSON('vapid', webpush.generateVAPIDKeys(), { onlyIfNew: true }); k = await ler(); }
  return k;
}
export const site = () => (process.env.URL || '').replace(/\/$/, '');
export function enviador(k) {
  return (sub, corpo, urgente) => webpush.sendNotification(sub, corpo, { vapidDetails: { subject: site(), publicKey: k.publicKey, privateKey: k.privateKey }, TTL: urgente ? 3 * 3600 : 6 * 3600, urgency: 'high', timeout: 8000 });
}
