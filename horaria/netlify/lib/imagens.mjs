// Fotografias: usa a imagem que cada fonte publica para partilha (RSS ou og:image), sempre com crédito e link.
import { limpar } from './logica.mjs';
const MA = /(logo|default|placeholder|favicon|sprite|avatar|blank|pixel|1x1|\.svg|\.gif)(\b|[^a-z])/i;
export function urlImagem(u, base) {
  try { const x = new URL(limpar(u), base); if (x.protocol === 'http:') x.protocol = 'https:'; return x.protocol === 'https:' && !MA.test(x.pathname) && x.href.length < 900 ? x.href : null; } catch { return null; }
}
const l = v => [].concat(v ?? []);
export function imagemDoFeed(x) {
  const m = [...l(x['media:content']), ...l(x['media:group']).flatMap(g => l(g?.['media:content']))].filter(a => a?.['@_url'] && !/video|audio/.test((a['@_type'] || '') + (a['@_medium'] || '')))
    .sort((a, b) => (+b['@_width'] || 0) - (+a['@_width'] || 0));
  const html = [x['content:encoded'], x.description, x.content].map(v => typeof v === 'object' ? v?.['#text'] : v).filter(Boolean).join(' ');
  const c = [...m.map(a => a['@_url']), ...l(x.enclosure).filter(a => /image/.test(a?.['@_type'] || '') || /\.(jpe?g|png|webp)/i.test(a?.['@_url'] || '')).map(a => a['@_url']), ...l(x['media:thumbnail']).map(a => a?.['@_url']),
    ...l(x.image).map(a => typeof a === 'string' ? a : a?.url), ...l(x['imagem-destaque']).map(a => typeof a === 'string' ? a : a?.['#text']), (/<img[^>]+src=["']([^"']+)/i.exec(html) || [])[1]];
  for (const u of c) { const r = u && urlImagem(u); if (r) return r; }
  return null;
}
// Só páginas de artigo: capas e secções dão sempre uma imagem genérica.
export const eArtigo = u => { try { const x = new URL(u); return x.protocol === 'https:' && !/(^|\.)(substack\.com|aiaffairs\.com|arrow-ai\.us)$/.test(x.hostname) && !/^(localhost|[\d.]+|\[.*)$/.test(x.hostname) && x.pathname.split('/').filter(Boolean).some(p => p.length > 22) && !/\.pdf$/i.test(x.pathname); } catch { return false; } };
export function imagemDaPagina(html, base) {
  for (const t of html.match(/<meta\b[^>]+>/gi) || []) if (/(property|name)=["']?(og:image(:secure_url|:url)?|twitter:image(:src)?)["'\s>]/i.test(t)) { const r = urlImagem((/content=["']([^"']+)/i.exec(t) || [])[1] || '', base); if (r) return r; }
  return null;
}
async function lerInicio(r, max = 250000) { if (!r.body?.getReader) return (await r.text()).slice(0, max); const d = new TextDecoder, g = r.body.getReader(); let t = ''; while (t.length < max) { const { done, value } = await g.read(); if (done) break; t += d.decode(value, { stream: true }); if (/<\/head>/i.test(t)) break; } g.cancel().catch(() => { }); return t; }
// Procura as imagens que faltam, com limite de tempo. O que não couber fica para a recolha seguinte.
export async function procurar(urls, cache, { buscar, limite = 12000, agora = Date.now() }) {
  const fila = [...new Set(urls)].filter(u => !(u in cache) && eArtigo(u)), fim = Date.now() + limite;
  const um = async () => { while (fila.length && Date.now() < fim) { const u = fila.shift(); try { const r = await buscar(u, { signal: AbortSignal.timeout(Math.max(500, Math.min(5000, fim - Date.now()))), headers: { 'user-agent': 'Mozilla/5.0 (compatible; WorldNews360/1.0; pre-visualizacao de links)', accept: 'text/html' } }); cache[u] = r.ok && r.text ? imagemDaPagina(await lerInicio(r), u) : null; } catch { cache[u] = null; } } };
  await Promise.all(Array.from({ length: 12 }, um)); return fila.length;
}
