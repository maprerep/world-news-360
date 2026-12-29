// Gera a pasta diaria/ a partir de constante/. Altere só constante/ e corra: node montar.mjs
import fs from 'node:fs';
fs.rmSync('diaria', { recursive: true, force: true });
fs.cpSync('constante', 'diaria', { recursive: true, filter: p => !/node_modules|\.netlify$/.test(p) });
const troca = (f, ...r) => { let t = fs.readFileSync('diaria/' + f, 'utf8'); for (const [a, b] of r) { if (!t.includes(a)) throw new Error(f + ': falta ' + a); t = t.replaceAll(a, b); } fs.writeFileSync('diaria/' + f, t); };
troca('netlify/lib/modo.mjs', ["MODO = 'constante'", "MODO = 'diaria'"]);
troca('public/modo.js', ["'constante'", "'diaria'"]);
troca('public/sw.js', ["'wn360-1'", "'wn360-diaria-1'"]);
troca('public/index.html', ['<title>World News 360</title>', '<title>World News 360 Diário</title>'], ['content="World News"', 'content="World News Diário"'], ['Jornal da manhã e avisos de notícias importantes.', 'Jornal da manhã, uma vez por dia.']);
troca('public/manifest.webmanifest', ['"name":"World News 360"', '"name":"World News 360 Diário"'], ['"short_name":"World News"', '"short_name":"World News Diário"'], ['jornal da manhã e avisos de notícias importantes', 'jornal da manhã, uma vez por dia']);
troca('netlify/functions/vigia.mjs', ['ciclo', 'cicloDiario'], ['/cicloDiario.mjs', '/ciclo.mjs'], ["'*/15 * * * *'", "'0,30 * * * *'"]);
troca('package.json', ['"world-news-360"', '"world-news-360-diaria"']);
