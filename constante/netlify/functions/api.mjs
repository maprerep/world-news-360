import { loja, chaves, enviador, site } from '../lib/dados.mjs';
import { recolher as recolherTudo, publico, velha, completarImagens } from '../lib/ciclo.mjs';
import { MODO } from '../lib/modo.mjs';
import { chave, subscricaoValida, preferencias, mensagem } from '../lib/logica.mjs';
const J = (d, st = 200, c = 'no-store', cdn) => new Response(JSON.stringify(d), { status: st, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': c, ...(cdn ? { 'netlify-cdn-cache-control': cdn } : {}) } });
const MAX = 20; // telemóveis da família
export async function tratar(req, { s, enviar, k, base, recolher, completar }) {
  const r = new URL(req.url).pathname.replace(/^\/api\//, '');
  if (req.method === 'GET' && r === 'chave') return J({ chave: k.publicKey }, 200, 'public, max-age=3600');
  if (req.method === 'GET' && r === 'noticias') {
    let e = await s.get('estado', { type: 'json' });
    // Rede de segurança: se ainda não há notícias do dia, recolhe ao abrir (no máximo de 10 em 10 minutos).
    if (!e || e.v !== 2 || (velha(e, Date.now(), MODO === 'diaria' ? 20 : 2) && Date.now() - (e.tentativa || 0) > 6e5)) { await recolher(); e = await s.get('estado', { type: 'json' }); }
    else if (e.faltam && completar && Date.now() - (e.tentativaImg || e.tentativa || 0) > 2e4) { await completar(); e = await s.get('estado', { type: 'json' }); }
    return e ? J(publico(e), 200, 'no-cache', 'public, max-age=30') : J({ erro: 'Ainda sem notícias.' }, 503);
  }
  if (req.method !== 'POST') return J({ erro: 'Não encontrado.' }, 404);
  const t = await req.text(); if (t.length > 6000) return J({ erro: 'Pedido grande demais.' }, 413);
  let b; try { b = JSON.parse(t); } catch { return J({ erro: 'Pedido inválido.' }, 400); }
  if (!subscricaoValida(b?.sub)) return J({ erro: 'Subscrição inválida.' }, 400);
  const id = chave(b.sub.endpoint), key = 'sub/' + id, x = await s.get(key, { type: 'json' });
  if (r === 'subscrever') {
    if (!x && (await s.list({ prefix: 'sub/' })).blobs.length >= MAX) return J({ erro: 'Limite de telemóveis atingido.' }, 403);
    const prefs = preferencias(b.prefs); await s.setJSON(key, { sub: { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, prefs });
    if (!x) { const e = await s.get('estado', { type: 'json' }); await s.setJSON('env/' + id, { vistos: (e?.avisos || []).map(a => a.id) }); }
    return J({ ok: true, prefs });
  }
  if (!x) return J({ erro: 'Este telemóvel ainda não tem avisos ativos.' }, 404);
  if (r === 'cancelar') { await s.delete(key); await s.delete('env/' + id); return J({ ok: true }); }
  if (r === 'teste') {
    const tk = 'teste/' + id, u = await s.get(tk, { type: 'json' }); if (u && Date.now() - u.t < 15000) return J({ erro: 'Espere uns segundos antes de repetir.' }, 429);
    await s.setJSON(tk, { t: Date.now() });
    try { await enviar(x.sub, mensagem(base, { titulo: 'Aviso de teste', texto: MODO === 'diaria' ? 'Está a funcionar. O jornal da manhã chega assim.' : 'Está a funcionar. As notícias relevantes chegam assim.', caminho: MODO === 'diaria' ? '#jornal' : '#avisos', tag: 'teste-' + Date.now(), urgente: true }), true); return J({ ok: true }); }
    catch (e) { return J({ erro: 'O serviço de avisos recusou o envio (' + (e.statusCode || 'sem ligação') + ').' }, 502); }
  }
  return J({ erro: 'Não encontrado.' }, 404);
}
export default async req => {
  try { const s = loja(), k = await chaves(s), enviar = enviador(k), base = site(); return await tratar(req, { s, enviar, k, base, recolher: () => recolherTudo({ s, limiteImagens: 5000 }), completar: () => completarImagens({ s }) }); }
  catch (e) { console.error(e); return J({ erro: 'Erro interno. Tente daqui a pouco.' }, 500); }
};
export const config = { path: '/api/*' };
