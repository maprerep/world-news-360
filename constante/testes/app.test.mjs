import test from 'node:test'; import A from 'node:assert/strict';
import * as webpush from 'web-push'; import crypto from 'node:crypto';
import * as L from '../netlify/lib/logica.mjs'; import { ciclo, publico } from '../netlify/lib/ciclo.mjs'; import { tratar } from '../netlify/functions/api.mjs'; import { FONTES } from '../netlify/lib/fontes.mjs';
const T0 = Date.parse('2026-12-29T15:00:00Z');
const mem = () => { const m = new Map; return { m, get: async k => m.has(k) ? JSON.parse(m.get(k)) : null, setJSON: async (k, v, o) => { if (!(o?.onlyIfNew && m.has(k))) m.set(k, JSON.stringify(v)); }, delete: async k => m.delete(k), list: async ({ prefix }) => ({ blobs: [...m.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })) }) }; };
const feed = l => `<?xml version="1.0"?><rss><channel>${l.map(([t, min, u = '/mundo/'], i) => `<item><title><![CDATA[${t}]]></title><link>https://x.pt${u}${encodeURIComponent(t)}</link><description>&lt;p&gt;Texto &amp;amp; resumo de ${i}&lt;/p&gt;</description><pubDate>${new Date(T0 + min * 6e4).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`;
const net = o => async u => { const f = FONTES.find(f => f.url === u); if (!f) return { ok: false, json: async () => null }; const x = o[f.nome]; if (x === 'erro') throw new Error('falhou'); return { ok: true, text: async () => feed(x || []) }; };
const ec = () => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); return { p256dh: e.getPublicKey('base64url'), auth: crypto.randomBytes(16).toString('base64url') }; };
const sub = n => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: ec() });
const S = (min, h, o = {}) => ({ hora: '07:00', fuso: 'America/Recife', avisos: 2, silencioDe: '22:00', silencioAte: '07:00', ...o });

test('lê o RSS e limpa HTML', () => { const l = L.lerFeed(feed([['Sismo forte no Chile', -5], ['Antigo', -60 * 48]]), FONTES[0], T0); A.equal(l.length, 1); A.equal(l[0].texto, 'Texto & resumo de 0'); A.equal(l[0].tema, 'Mundo'); });
test('junta a mesma notícia e separa outras', () => {
  const x = (titulo, fonte, m) => ({ id: titulo, titulo, fonte, link: 'https://a/' + titulo, quando: T0 + m, texto: '' });
  const g = L.agrupar([x('Sismo de magnitude 7,4 abala o Chile', 'A', 0), x('Chile atingido por sismo de magnitude 7,4', 'B', 1), x('Forte sismo abala Chile e gera alerta de tsunami', 'C', 2), x('Governo aprova aumento do salário mínimo', 'A', 3), x('Benfica vence Sporting no dérbi', 'B', 4)]);
  A.equal(g.length, 3); A.equal(g[0].fontes, 3); A.equal(L.nivel(g[0]), 3);
});
test('horas, fuso e silêncio', () => {
  A.equal(L.local('America/Recife', T0).min, 720); A.equal(L.local('Europe/Lisbon', T0).min, 900);
  A.ok(L.emSilencio({ silencioDe: '22:00', silencioAte: '07:00' }, 23 * 60)); A.ok(!L.emSilencio({ silencioDe: '22:00', silencioAte: '07:00' }, 420));
  A.deepEqual(L.preferencias({ hora: '99:00', fuso: 'x' }).hora, '07:00');
});
test('recusa endereços que não são de avisos', () => { const k = ec(); A.ok(L.subscricaoValida({ endpoint: 'https://web.push.apple.com/abc', keys: k })); for (const e of ['http://fcm.googleapis.com/x', 'https://evil.com/x', 'https://push.apple.com.evil.com/x', 'https://127.0.0.1/']) A.ok(!L.subscricaoValida({ endpoint: e, keys: k })); });
test('ciclo completo: manhã, aviso, sem repetição, fonte em baixo, telemóvel removido', async () => {
  const s = mem(), env = []; const enviar = async (x, c, u) => { if (x.endpoint.endsWith('morto')) throw Object.assign(new Error, { statusCode: 410 }); env.push([x.endpoint.slice(-3), JSON.parse(c), u]); };
  const base = { s, enviar, site: 'https://w.app' };
  const post = (r, b) => tratar(new Request('https://w.app/api/' + r, { method: 'POST', body: JSON.stringify(b) }), { s, enviar, k: { publicKey: 'P' }, base: 'https://w.app', recolher: async () => { } });
  await ciclo({ ...base, buscar: net({ 'Público': [['Notícia calma sobre jardins de Lisboa', -30]] }), agora: T0 });
  const a = sub('and'), v = sub('viv'), m = sub('morto');
  A.equal((await post('subscrever', { sub: a, prefs: S() })).status, 200); await post('subscrever', { sub: v, prefs: S(0, 0, { fuso: 'Europe/Lisbon', silencioDe: '15:00', silencioAte: '16:00' }) }); await post('subscrever', { sub: m, prefs: S() });
  A.equal((await post('subscrever', { sub: { endpoint: 'https://evil.com' } })).status, 400);
  const N = { 'RTP Notícias': [['Sismo de magnitude 7,4 abala o Chile', 5]], 'Público': [['Chile atingido por sismo de magnitude 7,4', 8]], 'Observador': [['Sismo de magnitude 7,4 no Chile gera alerta de tsunami', 9]], 'Euronews': 'erro' };
  const r = await ciclo({ ...base, buscar: net(N), agora: T0 + 15 * 6e4 });
  A.equal(r.avisos, 1); A.equal(r.fontes.Euronews.ok, false); A.deepEqual(env.map(e => e[0]), ['and']);
  const n = env[0][1]; A.equal(n.web_push, 8030); A.match(n.notification.title, /^URGENTE: /); A.match(n.notification.navigate, /^https:\/\/w\.app\/#aviso-/); A.equal(n.notification.silent, false); A.ok(!s.m.has('sub/' + L.chave(m.endpoint)));
  await ciclo({ ...base, buscar: net(N), agora: T0 + 30 * 6e4 }); A.equal(env.length, 1);
  await ciclo({ ...base, buscar: net(N), agora: T0 + 61 * 6e4 }); A.equal(env.length, 2); A.equal(env[1][0], 'viv'); // fim do silêncio
  const M = Date.parse('2026-12-30T10:00:00Z'); await ciclo({ ...base, buscar: net({}), agora: M - 9e5 }); A.equal(env.filter(e => e[0] === 'and').length, 1);
  await ciclo({ ...base, buscar: net({}), agora: M }); await ciclo({ ...base, buscar: net({}), agora: M + 9e5 });
  const b = env.filter(e => e[1].notification.tag === 'manha' && e[0] === 'and'); A.equal(b.length, 1); A.equal(b[0][1].notification.body, L.FRASE); A.equal(b[0][1].notification.title, 'Bom dia!');
  const p = publico(await s.get('estado'), T0 + 61 * 6e4); A.ok(p.edicao.automatica); A.equal(p.avisos.length, 1);
  A.equal((await post('teste', { sub: a })).status, 200); A.equal((await post('teste', { sub: a })).status, 429); A.equal((await post('cancelar', { sub: a })).status, 200); A.equal((await post('teste', { sub: a })).status, 404);
});
test('o envio cifrado é aceite pela biblioteca', () => { const k = webpush.generateVAPIDKeys(); const d = webpush.generateRequestDetails(sub('x'), L.mensagem('https://w.app', { titulo: 'a', texto: 'b', caminho: '#', tag: 't' }), { vapidDetails: { subject: 'https://w.app', ...k }, TTL: 60, urgency: 'high' }); A.equal(d.headers.Urgency, 'high'); A.ok(d.body.length > 50); });

import { cicloDiario } from '../netlify/lib/ciclo.mjs';
test('versão diária: uma recolha por manhã, sem avisos de notícias', async () => {
  const s = mem(), env = []; let pedidos = 0, paginas = 0; const n = net({ 'RTP Notícias': [['Sismo de magnitude 7,4 abala o Chile', 5]], 'Público': [['Chile atingido por sismo de magnitude 7,4', 8]], 'Observador': [['Sismo de magnitude 7,4 no Chile gera alerta', 9]] });
  let cair = false; const buscar = async u => { pedidos++; if (/x\.pt/.test(u)) paginas++; if (cair) throw new Error('rede'); return n(u); };
  const o = { s, enviar: async (x, c) => env.push([x.endpoint.slice(-3), JSON.parse(c).notification.tag]), site: 'https://w.app', buscar };
  await s.setJSON('sub/a', { sub: sub('viv'), prefs: S(0, 0, { fuso: 'Europe/Lisbon' }) }); await s.setJSON('sub/b', { sub: sub('mar'), prefs: S(0, 0, { fuso: 'America/Recife' }) });
  const D0 = Date.parse('2026-12-30T00:00:00Z'); cair = true; const f = await cicloDiario({ ...o, agora: D0 + 7 * 36e5 }); A.ok(f.erro); A.equal(env.length, 0); cair = false; pedidos = paginas = 0;
  for (let m = 450; m < 24 * 60; m += 30) await cicloDiario({ ...o, agora: D0 + m * 6e4 });
  A.deepEqual(env, [['viv', 'manha'], ['mar', 'manha']]); A.equal(pedidos - paginas, FONTES.length + 1);
  for (let m = 0; m < 24 * 60; m += 30) await cicloDiario({ ...o, agora: D0 + 864e5 + m * 6e4 });
  A.equal(env.length, 4); A.equal(pedidos - paginas, 2 * (FONTES.length + 1));
});

test('ritmo de hora a hora: o aviso chega na recolha seguinte, uma só vez', async () => {
  const s = mem(), env = []; const o = { s, enviar: async (x, c) => env.push(JSON.parse(c).notification.tag), site: 'https://w.app' }, H = 36e5;
  await ciclo({ ...o, buscar: net({ 'Público': [['Notícia calma sobre jardins de Lisboa', -30]] }), agora: T0 });
  await s.setJSON('sub/a', { sub: sub('mar'), prefs: S(0, 0, { fuso: 'Europe/Lisbon' }) });
  const N = { 'RTP Notícias': [['Sismo de magnitude 7,4 abala o Chile', 2]], 'Público': [['Chile atingido por sismo de magnitude 7,4', 20]], 'Observador': [['Sismo de magnitude 7,4 no Chile gera alerta', 50]] };
  for (let h = 1; h <= 23; h++) await ciclo({ ...o, buscar: net(N), agora: T0 + h * H });
  A.equal(env.filter(t => t !== 'manha').length, 1); A.equal(env.filter(t => t === 'manha').length, 1);
});

import * as I from '../netlify/lib/imagens.mjs';
test('fotografias: do feed, da página e sem genéricas', async () => {
  const x = L.lerFeed(`<rss><channel><item><title>Um título qualquer aqui</title><link>https://a.pt/x</link><pubDate>${new Date(T0).toUTCString()}</pubDate><media:content url="http://a.pt/f.jpg?w=1&amp;h=2" medium="image"/></item></channel></rss>`, FONTES[0], T0);
  A.equal(x[0].img, 'https://a.pt/f.jpg?w=1&h=2');
  A.equal(I.imagemDaPagina('<meta content="/foto.jpg" property="og:image">', 'https://b.pt/a'), 'https://b.pt/foto.jpg'); A.equal(I.imagemDaPagina('<meta property="og:image" content="https://b.pt/logo.png">', 'https://b.pt/a'), null);
  A.ok(!I.eArtigo('https://www.aljazeera.com/asia/')); A.ok(!I.eArtigo('https://127.0.0.1/um-artigo-com-nome-comprido-aqui')); A.ok(I.eArtigo('https://b.pt/2026/um-artigo-com-nome-comprido-aqui'));
  const c = {}; const n = await I.procurar(['https://b.pt/um-artigo-com-nome-comprido-aqui'], c, { buscar: async () => ({ ok: true, text: async () => '<meta property="og:image" content="https://b.pt/f.jpg">' }) }); A.equal(n, 0); A.deepEqual(Object.values(c), ['https://b.pt/f.jpg']);
});

test('a imagem de um artigo partilhado vai só para a notícia certa', () => {
  const f = (url, veiculo = 'X') => ({ veiculo, url, angulo: '' }), u1 = 'https://c.br/desemprego-brasil-pnad-ibge-dezembro', u2 = 'https://d.com/girl-killed-and-other-mideast-news-today', u3 = 'https://e.com/girl-killed-and-other-mideast-news-today';
  const n = (id, titulo, ...fontes) => ({ id, titulo, fontes });
  const est = { atualizado: T0, itens: [], avisos: [], fontes: {}, imgs: { [u1]: 'https://i/1.jpg', [u2]: 'https://i/2.jpg', [u3]: 'https://i/3.jpg' }, edicao: { data: '2026-12-29', gerada: new Date(T0).toISOString(), blocos: [{ titulo: 'B', noticias: [n('a', 'Desemprego no Brasil cai para 5%', f(u1)), n('b', 'Lula condena ataque', f(u1)), n('c', 'Ataque no Iémen', f(u2)), n('d', 'Menina morta em Gaza', f(u3))] }] } };
  A.deepEqual(publico(est, T0).edicao.blocos[0].noticias.map(x => x.imagens.length), [1, 0, 0, 0]);
});
