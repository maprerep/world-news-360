// Fontes RSS oficiais. Para juntar uma fonte, acrescente uma linha.
// zona: "PT" ou "BR" (usada quando a notícia é nacional).
export const FONTES = [
  { nome: 'RTP Notícias', url: 'https://www.rtp.pt/noticias/rss', zona: 'PT' },
  { nome: 'Público', url: 'https://feeds.feedburner.com/PublicoRSS', zona: 'PT' },
  { nome: 'Observador', url: 'https://observador.pt/feed/', zona: 'PT' },
  { nome: 'Euronews', url: 'https://pt.euronews.com/rss', zona: 'MUNDO' },
  { nome: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml', zona: 'BR' },
  { nome: 'InfoMoney', url: 'https://www.infomoney.com.br/feed/', zona: 'BR' },
];
// Edição escrita pela tarefa diária do Claude (ramo "edicoes" do repositório).
export const EDICAO_URL = process.env.EDICAO_URL || 'https://raw.githubusercontent.com/maprerep/world-news-360/edicoes/edicao.json';
