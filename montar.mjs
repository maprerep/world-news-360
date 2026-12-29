// Gera as pastas diaria/ e horaria/ a partir de constante/. Altere só constante/ e corra: node montar.mjs
import fs from 'node:fs';
function versao({ pasta, Nome, resumo, cron, funcao }) {
  fs.rmSync(pasta, { recursive: true, force: true });
  fs.cpSync('constante', pasta, { recursive: true, filter: p => !/node_modules|\.netlify$/.test(p) });
  const troca = (f, ...r) => { let t = fs.readFileSync(`${pasta}/${f}`, 'utf8'); for (const [a, b] of r) { if (!t.includes(a)) throw new Error(f + ': falta ' + a); t = t.replaceAll(a, b); } fs.writeFileSync(`${pasta}/${f}`, t); };
  troca('netlify/lib/modo.mjs', ["MODO = 'constante'", `MODO = '${pasta}'`]);
  troca('public/modo.js', ["'constante'", `'${pasta}'`]);
  troca('public/sw.js', ["'wn360-1'", `'wn360-${pasta}-1'`]);
  troca('public/index.html', ['<title>World News 360</title>', `<title>World News 360 ${Nome}</title>`], ['content="World News"', `content="World News ${Nome}"`], ['Jornal da manhã e avisos de notícias importantes.', `Jornal da manhã${resumo}.`]);
  troca('public/manifest.webmanifest', ['"name":"World News 360"', `"name":"World News 360 ${Nome}"`], ['"short_name":"World News"', `"short_name":"World News ${Nome}"`], ['jornal da manhã e avisos de notícias importantes', `jornal da manhã${resumo}`]);
  if (funcao) troca('netlify/functions/vigia.mjs', ['ciclo', funcao], [`/${funcao}.mjs`, '/ciclo.mjs']);
  troca('netlify/functions/vigia.mjs', ["'*/15 * * * *'", `'${cron}'`]);
  troca('package.json', ['"world-news-360"', `"world-news-360-${pasta}"`]);
}
versao({ pasta: 'diaria', Nome: 'Diário', resumo: ', uma vez por dia', cron: '0,30 * * * *', funcao: 'cicloDiario' });
versao({ pasta: 'horaria', Nome: 'Hora a Hora', resumo: ' e avisos, com atualização de hora a hora', cron: '0 * * * *' });
