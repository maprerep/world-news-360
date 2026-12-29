import { XMLParser } from 'fast-xml-parser';
import { createHash } from 'node:crypto';
import { imagemDoFeed } from './imagens.mjs';

const xml = new XMLParser({ ignoreAttributes: false, trimValues: true, processEntities: true, htmlEntities: true });
const txt = v => typeof v === 'object' && v ? (v['#text'] ?? '') : (v ?? '');
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
export const limpar = s => String(s ?? '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 31 && c < 0x10ffff ? String.fromCodePoint(c) : ' '; })
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? ' ').replace(/\s+/g, ' ').trim();
const curto = (s, n) => s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n)) + '…';
export const chave = s => createHash('sha256').update(s).digest('hex').slice(0, 16);
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function lerFeed(corpo, fonte, agora = Date.now()) {
  const d = xml.parse(corpo), ch = d.rss?.channel ?? d['rdf:RDF'] ?? d.feed;
  if (!ch) throw new Error('formato desconhecido');
  const it = [].concat(ch.item ?? d['rdf:RDF']?.item ?? ch.entry ?? []);
  return it.map(x => {
    const link = String(txt(x.link) || x.link?.['@_href'] || '').trim(), titulo = curto(limpar(txt(x.title)), 200);
    let quando = Date.parse(txt(x.pubDate) || txt(x['dc:date']) || txt(x.published) || txt(x.updated));
    if (!titulo || !/^https?:\/\//.test(link) || !quando) return null;
    if (quando > agora + 6e5) quando = agora;
    const cat = [].concat(x.category ?? []).map(txt).map(limpar).join(' ');
    return { id: chave(link), titulo, link, quando, fonte: fonte.nome, zona: fonte.zona, texto: curto(limpar(txt(x.description) || txt(x.summary)), 240), tema: tema(titulo, link, cat), img: imagemDoFeed(x) || undefined };
  }).filter(Boolean).filter(x => agora - x.quando < 36 * 36e5);
}

const TEMAS = [
  ['Desporto', /desporto|futebol|esportes?\/|liga dos campe|campeonato|benfica|sporting|fc porto|flamengo|palmeiras/],
  ['Economia', /economia|mercados?|bolsas?\b|inflac|petroleo|ibovespa|dolar|juros|selic|desemprego|investimento|orcamento/],
  ['Ciência e saúde', /ciencia|saude|vacina|hospital|estudo revela|espaco|nasa|virus|clima\b/],
  ['Tecnologia', /tecnologia|inteligencia artificial|\bia\b|google|apple|openai|chips?\b/],
  ['Cultura', /cultura|musica|cinema|teatro|livros?|lazer|\/cult\//],
];
const MUNDO = /\/(mundo|internacional|my-europe|europa)\/|\b(eua|estados unidos|russia|ucrania|israel|gaza|irao|china|cuba|trump|putin|nato|onu|venezuela|franca|alemanha|espanha|reino unido)\b/;
export function tema(t, link = '', cat = '') { const s = norm(t + ' ' + link.replace(/^https?:\/\/[^/]+/, ' ') + ' ' + cat); return TEMAS.find(x => x[1].test(s))?.[0] || (MUNDO.test(s) ? 'Mundo' : 'Geral'); }

const VAZIAS = new Set('a o as os um uma de do da dos das em no na nos nas por para com sem sob sobre entre e ou que se ao aos mais menos como quando onde ja nao sim foi ser sao esta este esse essa isto pelo pela pelos pelas apos ate diz dizem afirma ano anos dia dias hoje novo nova vai tem ha seu sua seus suas contra desde mil depois antes ainda pode quer faz'.split(' '));
export const palavras = t => new Set(norm(t).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => (w.length > 2 || w === 'ue') && !VAZIAS.has(w)).map(w => w.slice(0, 6)));
export const comuns = (a, b) => { let n = 0; for (const x of a) if (b.has(x)) n++; return n; };
const iguais = (a, b) => { const n = comuns(a, b); return n >= 3 || (n >= 2 && n / (a.size + b.size - n) >= .28); };
export const opiniao = x => /\/(opiniao|programas|colunas?|cronica|blogues?|podcasts?)\//.test(x.link) || /^(opini[aã]o|editorial|podcast)\b/i.test(x.titulo);

export function agrupar(itens) {
  const g = [];
  for (const x of [...itens].filter(x => !opiniao(x)).sort((a, b) => a.quando - b.quando)) {
    const p = palavras(x.titulo);
    // Compara com a primeira notícia do grupo e com mais uma, para não juntar assuntos em cadeia.
    const c = g.find(c => x.quando - c.fim < 12 * 36e5 && iguais(p, c.ps[0])) || g.find(c => x.quando - c.fim < 12 * 36e5 && c.ps.filter(q => iguais(p, q)).length >= 2);
    if (c) { c.itens.push(x); c.ps.push(p); c.fim = x.quando; } else g.push({ itens: [x], ps: [p], fim: x.quando });
  }
  return g.map(c => ({ id: c.itens[0].id, itens: c.itens, fontes: new Set(c.itens.map(i => i.fonte)).size, inicio: c.itens[0].quando, fim: c.fim }));
}

const URGENTE = /\b(sismo|terramoto|terremoto|tsunami|explos|atentad|ataque|bombarde|guerra|cessar-?fogo|tregua|mortos|morre|morreu|assassin|queda de aviao|acidente aereo|demite|demissao|renuncia|golpe|estado de emergencia|calamidade|alerta vermelho|apagao|pandemia|incendio|tiroteio|invas|nuclear|evacua)/;
export const nivel = g => { const u = g.itens.some(i => URGENTE.test(norm(i.titulo))); return g.fontes >= 4 || (g.fontes >= 3 && u) ? 3 : g.fontes >= 3 || (g.fontes >= 2 && u) ? 2 : g.fontes >= 2 ? 1 : 0; };
export const NOME_NIVEL = { 3: 'Muito importante', 2: 'Importante', 1: 'A acompanhar' };

export function novosAvisos(grupos, avisos, agora = Date.now()) {
  const rec = avisos.filter(a => agora - a.quando < 24 * 36e5), out = [];
  for (const g of grupos) {
    const n = nivel(g); if (!n || agora - g.inicio > 4 * 36e5 || agora - g.fim > 2 * 36e5) continue;
    const ids = new Set(g.itens.map(i => i.id)), ps = g.itens.map(i => palavras(i.titulo));
    const ant = [...rec, ...out].find(a => a.fontes.some(f => ids.has(f.id)) || a.fontes.some(f => ps.some(p => comuns(p, palavras(f.titulo)) >= 2)));
    if (ant && ant.nivel >= n) continue;
    if (ant && !ant.fontes.some(f => ids.has(f.id))) continue;          // desenvolvimento de assunto já avisado
    out.push(fazAviso(g, n, agora, ant));
  }
  return out;
}
const fazAviso = (g, n, agora, ant) => {
  const v = new Map; for (const i of g.itens) if (!v.has(i.fonte)) v.set(i.fonte, i);
  const l = [...v.values()], top = [...l].sort((a, b) => b.texto.length - a.texto.length)[0];
  return { id: chave(g.id + n), nivel: n, quando: agora, titulo: top.titulo, texto: top.texto, tema: top.tema, substitui: ant?.id, fontes: l.map(({ id, titulo, link, fonte, quando, img }) => ({ id, titulo, link, fonte, quando, img })) };
};

export function local(fuso, agora = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(agora).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute };
}
const min = h => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
export const FUSOS = ['Europe/Lisbon', 'America/Recife', 'America/Sao_Paulo', 'Europe/Paris', 'Atlantic/Azores', 'Atlantic/Madeira'];
export function preferencias(p = {}) {
  const h = (v, d) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : d;
  return { hora: h(p.hora, '07:00'), fuso: FUSOS.includes(p.fuso) ? p.fuso : 'Europe/Lisbon', manha: p.manha !== false, avisos: [0, 1, 2, 3].includes(p.avisos) ? p.avisos : 2, silencioDe: h(p.silencioDe, '22:30'), silencioAte: h(p.silencioAte, '07:00'), nome: limpar(p.nome).slice(0, 30) };
}
export function emSilencio(p, m) { const a = min(p.silencioDe), b = min(p.silencioAte); return a === b ? false : a < b ? m >= a && m < b : m >= a || m < b; }
export function horaDaManha(p, est, agora) { const l = local(p.fuso, agora), d = l.min - min(p.hora); return p.manha && d >= 0 && d < 120 && est.manha !== l.dia ? l.dia : null; }
// Nível 1..3 mínimo escolhido; máximo diário e pausa entre avisos para não cansar.
export function avisoPara(p, est, avisos, agora) {
  if (!p.avisos) return null; const l = local(p.fuso, agora);
  if (emSilencio(p, l.min)) return null;
  const hoje = est.dia === l.dia ? est.n || 0 : 0;
  const a = avisos.filter(a => a.nivel >= p.avisos && agora - a.quando < 90 * 6e4 && !(est.vistos || []).includes(a.id)).sort((a, b) => b.nivel - a.nivel || b.quando - a.quando)[0];
  if (!a) return null;
  if (a.nivel < 3 && (hoje >= 6 || agora - (est.ultimo || 0) < 45 * 6e4)) return null;
  if (hoje >= 10) return null;
  return { aviso: a, dia: l.dia, n: hoje + 1 };
}

export function edicaoAutomatica(grupos, agora) {
  const r = grupos.filter(g => agora - g.fim < 24 * 36e5).sort((a, b) => b.fontes - a.fontes || b.fim - a.fim), usados = new Set;
  const not = g => { usados.add(g.id); const a = fazAviso(g, nivel(g), g.fim); return { id: 'r-' + g.id, titulo: a.titulo, texto: a.texto, tema: a.tema, quando: g.fim, fontes: a.fontes.map(f => ({ veiculo: f.fonte, url: f.link, angulo: f.titulo, img: f.img })) }; };
  const bl = (titulo, f, n) => ({ titulo, noticias: r.filter(g => !usados.has(g.id) && f(g)).slice(0, n).map(not) });
  const t = x => g => g.itens.some(i => i.tema === x), z = x => g => g.itens[0].zona === x && g.itens[0].tema !== 'Mundo';
  return { automatica: true, data: local('Europe/Lisbon', agora).dia, gerada: new Date(agora).toISOString(), resumo: '', atencao: [], blocos: [bl('Principais notícias', g => g.fontes > 1, 8), bl('Mundo', t('Mundo'), 8), bl('Portugal', g => z('PT')(g) && t('Geral')(g), 5), bl('Brasil', g => z('BR')(g) && t('Geral')(g), 5), bl('Economia', t('Economia'), 5), bl('Ciência e saúde', t('Ciência e saúde'), 4), bl('Tecnologia', t('Tecnologia'), 4), bl('Desporto', t('Desporto'), 4)].filter(b => b.noticias.length) };
}
export function edicaoValida(e) { return !!e && /^\d{4}-\d\d-\d\d$/.test(e.data) && Array.isArray(e.blocos) && e.blocos.length > 0 && e.blocos.every(b => typeof b.titulo === 'string' && Array.isArray(b.noticias) && b.noticias.every(n => n.id && n.titulo && Array.isArray(n.fontes))); }
const PUSH = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function subscricaoValida(s) { try { const u = new URL(s.endpoint); return u.protocol === 'https:' && !u.port && PUSH.test(u.hostname) && s.endpoint.length < 1500 && /^[\w-]{80,100}={0,2}$/.test(s.keys.p256dh) && /^[\w-]{20,30}={0,2}$/.test(s.keys.auth); } catch { return false; } }
// Formato aceite pelo iPhone (Declarative Web Push) e pelo sw.js no Android.
export const mensagem = (site, { titulo, texto, caminho, tag, urgente, imagem }) => JSON.stringify({ web_push: 8030, notification: { title: titulo, body: texto, navigate: site + '/' + caminho, lang: 'pt', dir: 'ltr', silent: false, tag, icon: site + '/icone-192.png', badge: site + '/emblema.png', requireInteraction: !!urgente, data: { urgente: !!urgente, imagem } } });
export const FRASE = 'O mundo já está atualizado. Confira as notícias mais importantes de hoje.';
