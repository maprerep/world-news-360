import { FONTES, EDICAO_URL } from './fontes.mjs';
import * as L from './logica.mjs';
import { procurar } from './imagens.mjs';
import { MODO } from './modo.mjs';

const leitor = s => async (k, d) => (await s.get(k, { type: 'json' })) ?? d;
const VAZIO = { itens: [], avisos: [], fontes: {}, edicao: null };

// Recolhe as fontes, agrupa e deteta o que é relevante. Tudo é injetável para testes.
export async function recolher({ s, buscar = fetch, agora = Date.now(), limiteImagens: o_limite = 12000 }) {
  const est = await leitor(s)('estado', VAZIO);
  const estado = {};
  const [novos, edicao] = await Promise.all([
    Promise.all(FONTES.map(async f => {
      try {
        const r = await buscar(f.url, { signal: AbortSignal.timeout(9000), headers: { 'user-agent': 'WorldNews360/1.0 (leitor RSS pessoal)', accept: 'application/rss+xml, application/xml, text/xml' } });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const l = L.lerFeed(await r.text(), f, agora); estado[f.nome] = { ok: true, quando: agora, n: l.length }; return l;
      } catch (e) { estado[f.nome] = { ok: false, quando: est.fontes[f.nome]?.ok ? est.fontes[f.nome].quando : est.fontes[f.nome]?.quando ?? null, erro: String(e.message || e).slice(0, 80) }; return []; }
    })).then(x => x.flat()),
    buscar(EDICAO_URL + '?t=' + Math.floor(agora / 6e5), { signal: AbortSignal.timeout(9000) }).then(r => r.ok ? r.json() : null).then(e => L.edicaoValida(e) ? e : null).catch(() => null),
  ]);
  const m = new Map(est.itens.map(i => [i.id, i])); for (const i of novos) m.set(i.id, i);
  const itens = [...m.values()].filter(i => agora - i.quando < 36 * 36e5).sort((a, b) => b.quando - a.quando).slice(0, 700);
  const grupos = L.agrupar(itens), primeira = !est.itens.length;
  const na = L.novosAvisos(grupos, est.avisos, agora);
  const sub = new Set(na.map(a => a.substitui).filter(Boolean));
  const avisos = [...na, ...est.avisos.filter(a => !sub.has(a.id))].filter(a => agora - a.quando < 7 * 864e5).slice(0, 80);
  // Se nenhuma fonte respondeu, a hora da última atualização não muda.
  const ok = Object.values(estado).some(f => f.ok), novo = { itens, avisos, fontes: estado, edicao: edicao || est.edicao, atualizado: ok ? agora : est.atualizado || 0, tentativa: agora, v: 2, imgs: est.imgs || {} };
  await imagens(novo, { buscar, limite: o_limite });
  await s.setJSON('estado', novo);
  return { est: novo, primeira, novos: na.length, ok };
}

// Links cuja fotografia interessa: edição, avisos e notícias dadas por várias fontes.
async function imagens(est, o) {
  const g = L.agrupar(est.itens), com = new Set(est.itens.filter(i => i.img).map(i => i.link));
  const u = [...(est.edicao?.blocos || []).flatMap(b => b.noticias).flatMap(n => n.fontes.map(f => f.url)), ...est.avisos.slice(0, 20).flatMap(a => a.fontes.map(f => f.link)), ...g.filter(x => x.fontes > 1).flatMap(x => x.itens.map(i => i.link)), ...est.itens.slice(0, 120).map(i => i.link)].filter(x => x && !com.has(x));
  const usados = new Set(u); for (const k of Object.keys(est.imgs)) if (!usados.has(k)) delete est.imgs[k];
  est.faltam = await procurar(u, est.imgs, o); return est;
}
export async function completarImagens({ s, buscar = fetch, limite = 6000 }) { const est = await s.get('estado', { type: 'json' }); if (!est) return; est.imgs ||= {}; est.tentativaImg = Date.now(); await imagens(est, { buscar, limite }); await s.setJSON('estado', est); }

// Versão constante: recolhe sempre, envia o "Bom dia!" e os avisos.
export async function ciclo(o) {
  const { s, agora = Date.now() } = o, r = await recolher({ ...o, agora });
  return { ...await avisar({ ...o, agora, avisos: r.est.avisos, primeira: r.primeira }), itens: r.est.itens.length, avisos: r.novos, fontes: r.est.fontes };
}

// Versão diária: sai logo se não for a hora de ninguém. Recolhe no máximo uma vez por manhã.
export const velha = (est, agora, horas) => !est?.atualizado || agora - est.atualizado > horas * 36e5;
export async function cicloDiario(o) {
  const { s, agora = Date.now() } = o, ler = leitor(s), { blobs } = await s.list({ prefix: 'sub/' });
  const x = await Promise.all(blobs.map(async ({ key }) => { const u = await ler(key); return !!u && !!L.horaDaManha(L.preferencias(u.prefs), await ler('env/' + key.slice(4), {}), agora); }));
  if (!x.some(Boolean)) return { recolheu: false, enviados: 0 };
  let est = await ler('estado', null), recolheu = false;
  if (velha(est, agora, 12)) { const r = await recolher({ ...o, agora }); est = r.est; recolheu = true; if (!r.ok) return { recolheu, enviados: 0, erro: 'nenhuma fonte respondeu' }; }
  return { recolheu, ...await avisar({ ...o, agora, avisos: [] }) };
}

async function avisar({ s, enviar, site, agora, avisos, primeira }) {
  const ler = leitor(s);

  const { blobs } = await s.list({ prefix: 'sub/' }); let enviados = 0, falhas = 0;
  await Promise.all(blobs.map(async ({ key }) => {
    const x = await ler(key); if (!x) return; const p = L.preferencias(x.prefs), ek = 'env/' + key.slice(4), e = await ler(ek, {});
    if (primeira) e.vistos = avisos.map(a => a.id); // no arranque, não despeja o que já é antigo
    const mandar = async (corpo, urgente) => {
      try { await enviar(x.sub, corpo, urgente); enviados++; return true; }
      catch (er) { falhas++; if (er.statusCode === 404 || er.statusCode === 410) { await s.delete(key); await s.delete(ek); return null; } return false; }
    };
    const d = L.horaDaManha(p, e, agora);
    if (d) { const r = await mandar(L.mensagem(site, { titulo: 'Bom dia' + (p.nome ? ', ' + p.nome : '') + '!', texto: L.FRASE, caminho: '#jornal', tag: 'manha' }), false); if (r === null) return; if (r) e.manha = d; }
    const a = L.avisoPara(p, e, avisos, agora);
    if (a) { const r = await mandar(L.mensagem(site, { titulo: (a.aviso.nivel === 3 ? 'URGENTE: ' : '') + a.aviso.titulo, texto: (a.aviso.texto || 'Toque para ver a notícia.').slice(0, 180), caminho: '#aviso-' + a.aviso.id, tag: a.aviso.id, urgente: true, imagem: a.aviso.fontes.find(f => f.img)?.img }), true); if (r === null) return; if (r) Object.assign(e, { dia: a.dia, n: a.n, ultimo: agora, vistos: [a.aviso.id, a.aviso.substitui, ...(e.vistos || [])].filter(Boolean).slice(0, 120) }); }
    await s.setJSON(ek, e);
  }));
  return { enviados, falhas };
}
export function publico(est, agora = Date.now()) {
  if (MODO === 'diaria') agora = est.atualizado || agora; // a edição fica fixa até à manhã seguinte
  const g = L.agrupar(est.itens), fresca = est.edicao && agora - Date.parse(est.edicao.gerada) < 20 * 36e5;
  const ed = fresca ? est.edicao : L.edicaoAutomatica(g, agora), img = fotografias(est, ed);
  return {
    atualizado: est.atualizado, fontes: est.fontes,
    avisos: MODO === 'diaria' ? [] : est.avisos.slice(0, 40).map(a => ({ ...a, imagens: img(a.fontes.map(f => ({ veiculo: f.fonte, url: f.link, img: f.img })), a.titulo) })),
    edicao: { ...ed, blocos: ed.blocos.map(b => ({ ...b, noticias: b.noticias.map(n => ({ ...n, imagens: img(n.fontes, n.titulo) })) })) },
    ultimas: est.itens.slice(0, 120).map(({ zona, ...i }) => ({ ...i, img: i.img || est.imgs?.[i.link] || undefined })),
  };
}
// Junta as fotografias de cada fonte. Uma imagem repetida em artigos diferentes do mesmo meio é genérica e fica de fora.
// Um artigo citado em várias notícias só dá a imagem à notícia de que fala o seu endereço; sem certeza, a nenhuma.
const slug = u => { try { return new URL(u).pathname.split('/').filter(Boolean).sort((a, b) => b.length - a.length)[0] || u; } catch { return u; } };
function donos(ed) {
  const m = new Map; for (const n of ed.blocos.flatMap(b => b.noticias)) for (const f of n.fontes) { const k = slug(f.url); m.set(k, (m.get(k) || new Set).add(n.titulo)); }
  const d = new Map; for (const [k, ts] of m) if (ts.size > 1) { const p = L.palavras(k.replace(/-/g, ' ')), o = [...ts].map(t => ({ t, n: L.comuns(p, L.palavras(t)) })).sort((a, b) => b.n - a.n); d.set(k, o[0].n >= 2 && o[0].n > o[1].n ? o[0].t : null); }
  return d;
}
function fotografias(est, ed) {
  const dono = donos(ed);
  const imgs = est.imgs || {}, conta = new Map; for (const [u, s] of Object.entries(imgs)) if (s) conta.set(s, (conta.get(s) || new Set).add(u));
  for (const i of est.itens) if (i.img) conta.set(i.img, (conta.get(i.img) || new Set).add(i.link));
  const boa = s => s && (conta.get(s)?.size || 0) <= 1 ? s : null, base = est.itens.filter(i => i.img && boa(i.img)).map(i => ({ i, p: L.palavras(i.titulo) }));
  return (fontes, titulo) => {
    const r = [], ja = new Set, por = (src, fonte, link) => { if (src && !ja.has(src)) { ja.add(src); r.push({ src, fonte, link }); } };
    for (const f of fontes) if (!dono.has(slug(f.url)) || dono.get(slug(f.url)) === titulo) por(boa(f.img || imgs[f.url]), f.veiculo, f.url);
    if (!r.length) { const p = L.palavras(titulo); const m = base.map(b => ({ b, n: L.comuns(p, b.p) })).filter(x => x.n >= 3).sort((a, b) => b.n - a.n)[0]; if (m) por(m.b.i.img, m.b.i.fonte, m.b.i.link); }
    return r.slice(0, 5);
  };
}
