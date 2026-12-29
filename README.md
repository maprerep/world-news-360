# World News 360: app da família

App instalável (Android e iPhone) com jornal da manhã, últimas notícias e avisos com som.

- `public/`: a app. `sw.js` recebe os avisos.
- `netlify/functions/vigia.mjs`: corre a cada 15 minutos. Lê os RSS, deteta o que é relevante e envia avisos.
- `netlify/functions/api.mjs`: notícias, subscrição, teste e cancelamento.
- `netlify/lib/fontes.mjs`: lista de fontes. Uma linha por fonte.
- Ramo `edicoes`: ficheiro `edicao.json`, escrito pela tarefa diária do Claude. Não gera publicação na Netlify.

Não há chaves para configurar: as dos avisos são criadas e guardadas no Netlify Blobs no primeiro arranque.

Testes: `npm install` e `npm test`.
