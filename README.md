# World News 360

Duas versões da mesma app, cada uma na sua pasta. Na Netlify, a escolha faz-se em "Base directory".

| Pasta | Recolha de notícias | Avisos |
|---|---|---|
| `constante` | A cada 15 minutos | "Bom dia!" e notícias importantes |
| `diaria` | Uma vez por dia, de manhã | Só o "Bom dia!" |

- `diaria/` é gerada a partir de `constante/`: altere só `constante/` e corra `node montar.mjs`.
- Fontes: `netlify/lib/fontes.mjs`. Avisos e recolha: `netlify/functions/vigia.mjs`.
- Ramo `edicoes`: ficheiro `edicao.json`, escrito pela tarefa diária do Claude. Não gera publicação na Netlify.
- Não há chaves para configurar: as dos avisos são criadas e guardadas no Netlify Blobs no primeiro arranque.
- Testes: dentro de cada pasta, `npm install` e `npm test`.
