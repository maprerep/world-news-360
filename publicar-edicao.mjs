// Converte os documentos do jornal (edição + notícias) em edicao.json para a app da família.
// Uso: node publicar-edicao.mjs dados.json saida.json
// dados.json = { "edicao": {documento edicoes/DATA}, "noticias": { "id": {documento noticias/id}, ... } }
import fs from 'node:fs';
import { edicaoValida } from './constante/netlify/lib/logica.mjs';
const { edicao: e, noticias: N } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const o = {
  data: e.data, gerada: e.gerada, resumo: e.resumo,
  atencao: (e.atencao || []).map(({ quando, texto }) => ({ quando, texto })),
  indicadores: (e.indicadores || []).map(({ nome, valor, nota }) => ({ nome, valor, nota })),
  blocos: e.blocos.map(b => ({ titulo: b.titulo, noticias: b.noticias.map(id => {
    const n = N[id]; if (!n) throw new Error('falta a notícia ' + id);
    return { id: id.slice(11), titulo: n.titulo, tema: n.categoria, texto: n.oQue, porque: n.porque, analise: n.analise, sabemos: n.sabemos, naoSabemos: n.naoSabemos, fontes: n.fontes };
  }) })),
};
if (!edicaoValida(o) || Number.isNaN(Date.parse(o.gerada))) throw new Error('edição inválida');
fs.writeFileSync(process.argv[3], JSON.stringify(o));
console.log('ok', o.data, o.blocos.reduce((a, b) => a + b.noticias.length, 0));
