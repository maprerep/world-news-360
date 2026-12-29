'use strict';
const $ = s => document.querySelector(s), arr = x => Array.isArray(x) ? x : [];
const e = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const url = u => /^https?:\/\//.test(u || '') ? e(u) : '#jornal';
const LS = { get(k, d) { try { return JSON.parse(localStorage.getItem('wn-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('wn-' + k, JSON.stringify(v)); } catch { } } };
const HORARIA = window.WN_MODO === 'horaria'; // versão com uma atualização por hora
const DIARIA = window.WN_MODO === 'diaria'; // versão com uma atualização por dia
if (DIARIA) { document.getElementById('nav-avisos').remove(); document.querySelector('nav').style.gridTemplateColumns = 'repeat(3,1fr)'; }
const NIV = { 3: 'Muito importante', 2: 'Importante', 1: 'A acompanhar' };
const FUSOS = [['Europe/Lisbon', 'Portugal continental'], ['America/Recife', 'Recife'], ['America/Sao_Paulo', 'Brasília e São Paulo'], ['Europe/Paris', 'Espanha e França'], ['Atlantic/Madeira', 'Madeira'], ['Atlantic/Azores', 'Açores']];
const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const naApp = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const meuFuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
let D = null, erro = false, reg = null, sub = null, chave = null, instalar = null, ocupado = false;
let P = { nome: '', hora: '07:00', auto: true, fuso: 'Europe/Lisbon', manha: true, avisos: 2, silencioDe: '22:30', silencioAte: '07:00', ...LS.get('prefs', {}) };
// Em modo automático, o fuso acompanha o telemóvel sempre que a app é aberta (viagens Brasil–Portugal).
const seguirFuso = () => { if (P.auto && FUSOS.some(f => f[0] === meuFuso)) P.fuso = meuFuso; }; seguirFuso();
let vistos = new Set(LS.get('vistos', [])), jaCarregou = LS.get('usado', false);

const quando = t => { const m = Math.round((Date.now() - t) / 6e4); if (m < 1) return 'agora mesmo'; if (m < 60) return `há ${m} min`; if (m < 720) return `há ${Math.round(m / 60)} h`; return new Date(t).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
const dia = s => { const [a, b, c] = String(s).split('-').map(Number); return c ? new Date(a, b - 1, c).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }) : ''; };
const ativo = () => !!sub && suporta && Notification.permission === 'granted';
function toast(t) { const x = $('#toast'); x.textContent = t; x.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => x.hidden = true, 4500); }

const topo = (h, p) => `<div class="top"><div class="w"><h1>${h}</h1>${p ? `<p>${p}</p>` : ''}</div></div>`;
// Fotografia da fonte por cima de um fundo desenhado: se a imagem falhar, fica o fundo.
const MUNDI = '<svg viewBox="0 0 200 120" aria-hidden="true"><g fill="none" stroke="currentColor"><circle cx="150" cy="60" r="62"/><ellipse cx="150" cy="60" rx="26" ry="62"/><path d="M88 60h124M96 30h108M96 90h108"/></g></svg>';
const foto = (n, i = 0, cred) => { const m = arr(n.imagens)[i]; return `<div class="ft" data-r="${e(JSON.stringify(arr(n.imagens).slice(i + 1).map(x => [x.src, x.fonte])))}">${MUNDI}<span>${e(n.tema || 'Mundo')}</span>${m ? `<img src="${url(m.src)}" alt="" referrerpolicy="no-referrer" loading="${cred ? 'eager' : 'lazy'}" decoding="async">${cred ? `<small>Imagem: ${e(m.fonte)}</small>` : ''}` : ''}</div>`; };
const link = n => `#${n.nivel ? 'aviso' : 'n'}-${e(n.id)}`;
const quem = n => { const f = arr(n.fontes).map(f => f.veiculo || f.fonte); return e(f.slice(0, 2).join(', ')) + (f.length > 2 ? ` e mais ${f.length - 2}` : ''); };
const linha = n => `<li><a href="${link(n)}">${foto(n)}<div>${n.nivel ? `<span class="nv n${+n.nivel}">${NIV[n.nivel]}</span>` : ''}<b>${e(n.titulo)}</b><span class="mut">${quem(n)}${n.nivel ? `, ${quando(n.quando)}` : ''}</span></div></a></li>`;
const grande = n => `<a class="gr" href="${link(n)}">${foto(n)}<b>${e(n.titulo)}</b><p>${e(n.texto)}</p><span class="mut">${quem(n)}</span></a>`;
const aviso = linha;
const V = {};
const convite = () => ativo() ? '' : `<div class="cx"><h2>${DIARIA ? 'Receba o jornal da manhã' : 'Receba os avisos'}</h2>${passos()}</div>`;
function passos() {
  if (iOS && !naApp) return `<p>No iPhone, os avisos só funcionam com a app no ecrã principal:</p><ol><li>Abra esta página no <b>Safari</b>.</li><li>Toque em <b>Partilhar</b>, o quadrado com a seta para cima.</li><li>Escolha <b>Adicionar ao ecrã principal</b>.</li><li>Abra a app pelo novo ícone e toque em <b>Ativar avisos</b>.</li></ol>`;
  if (!suporta) return '<p>Este navegador não permite avisos. No Android, use o Chrome. No iPhone, atualize para o iOS 16.4 ou mais recente.</p>';
  if (Notification.permission === 'denied') return `<p>Os avisos estão bloqueados neste telemóvel. Abra ${iOS ? 'Definições, Notificações, World News, e ligue “Permitir notificações” e “Sons”' : 'as definições da app ou do Chrome, entre em Notificações e permita'}.</p>`;
  return `<p>${DIARIA ? 'Um aviso com som por dia, “Bom dia!”, à hora que escolher.' : 'Aviso com som quando houver uma notícia importante, e “Bom dia!” à hora que escolher.'}</p><div class="row">${instalar ? '<button class="bt" data-a="instalar">Instalar a app</button>' : ''}<button class="bt r" data-a="ativar" ${ocupado ? 'disabled' : ''}>${ocupado ? 'A ativar…' : 'Ativar avisos'}</button></div>`;
}
const espera = () => topo('World News 360', erro ? 'Sem ligação às notícias.' : 'A abrir as notícias…') + (erro ? '<div class="w"><div class="row"><button class="bt p" data-a="atualizar">Tentar outra vez</button></div></div>' : '');
const todas = () => { const ja = new Set; return arr(D.edicao.blocos).flatMap(b => arr(b.noticias).filter(n => !ja.has(n.id) && ja.add(n.id)).map(n => ({ ...n, bloco: b.titulo }))); };
const ancora = s => 's-' + s.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '').toLowerCase();
V.jornal = () => {
  if (!D) return espera(); const j = D.edicao, h = new Date().getHours(), s = h < 12 ? 'Bom dia' : h < 19 ? 'Boa tarde' : 'Boa noite', a = arr(D.avisos).filter(a => a.nivel >= 2 && Date.now() - a.quando < 6 * 36e5).slice(0, 2);
  const T = todas(), cab = [...a, ...T.filter(n => arr(n.imagens).length), ...T].filter((n, i, l) => l.findIndex(x => x.id === n.id) === i).slice(0, 5), ja = new Set(cab.map(n => n.id));
  const bl = arr(j.blocos).map(b => ({ t: b.titulo, l: arr(b.noticias).filter(n => !ja.has(n.id) && ja.add(n.id)) })).filter(b => b.l.length), fita = arr(D.ultimas).slice(0, 14);
  return `<header class="est"><div class="w"><div class="marca"><i>WN</i><div><b>World News 360</b><span>${s}${P.nome ? ', ' + e(P.nome) : ''}</span></div></div><div class="rel"><b id="rel">${relogio()}</b><span>${dia(j.data).replace('-feira', '')}</span></div></div></header>
  <section class="palco" aria-label="Manchetes"><div class="car" id="car" tabindex="0">${cab.map((n, i) => `<a class="mc" href="${link(n)}">${foto(n, 0, 1)}<div class="gc"><em class="${n.nivel ? 'u' : ''}">${n.nivel ? 'Última hora' : e(n.tema || n.bloco)}</em><h2>${e(n.titulo)}</h2><p>${quem(n)}</p></div></a>`).join('')}</div><div class="pt">${cab.map((n, i) => `<button data-a="slide" data-i="${i}" aria-label="Manchete ${i + 1}" ${i ? '' : 'class="on"'}></button>`).join('')}</div></section>
  <div class="fita"><strong>Últimas</strong><div><p style="animation-duration:${Math.max(40, fita.length * 8)}s">${[0, 1].map(k => `<span ${k ? 'aria-hidden="true"' : ''}>${fita.map(i => `<a href="${url(i.link)}" target="_blank" rel="noopener" ${k ? 'tabindex="-1"' : ''}>${e(i.titulo)}</a>`).join('')}</span>`).join('')}</p></div></div>
  <div class="w">${erro ? '<p class="cx">Sem internet: está a ver a última cópia guardada.</p>' : ''}
  <button class="play" data-a="tv"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8z" fill="currentColor"/></svg><span><b>Ver o telejornal</b>${Math.min(T.length, 20)} notícias com imagem e voz</span></button>
  ${arr(j.indicadores).length ? `<div class="merc">${j.indicadores.map(i => `<div><span>${e(i.nome)}</span><b>${e(i.valor)}</b><small>${e(i.nota)}</small></div>`).join('')}</div>` : ''}
  ${j.resumo ? `<section class="sec"><h2>O mundo em 24 horas</h2><p class="lead">${e(j.resumo)}</p></section>` : ''}${convite()}
  <div class="chips">${bl.map(b => `<button data-a="ir" data-i="${ancora(b.t)}">${e(b.t)}</button>`).join('')}</div>
  ${bl.map(b => `<section class="sec" id="${ancora(b.t)}"><h2>${e(b.t)}</h2><div class="bl">${grande(b.l[0])}${b.l.length > 1 ? `<ul class="li">${b.l.slice(1).map(linha).join('')}</ul>` : ''}</div></section>`).join('')}
  ${arr(j.atencao).length ? `<section class="sec"><h2>Nas próximas horas</h2><div class="ag">${j.atencao.map(x => `<div><b>${e(x.quando)}</b>${e(x.texto)}</div>`).join('')}</div></section>` : ''}
  <p class="mut" style="margin-top:26px">Atualizado ${quando(D.atualizado)}. ${j.automatica ? 'Edição montada automaticamente com títulos e excertos das fontes.' : 'Resumos feitos por IA a partir das fontes indicadas. Podem conter erros.'} As imagens pertencem aos meios indicados e podem ser de arquivo.</p></div>`;
};
V.ultimas = () => D ? topo(DIARIA ? 'Todas as notícias' : 'Últimas', DIARIA ? `Recolhidas ${quando(D.atualizado)}. A próxima recolha é amanhã de manhã.` : `Atualizado ${quando(D.atualizado)}.`) + `<div class="w">${DIARIA ? '' : '<div class="row"><button class="bt" data-a="atualizar">Atualizar</button></div>'}<ul class="li duas">${arr(D.ultimas).map(i => `<li><a href="${url(i.link)}" target="_blank" rel="noopener">${foto({ tema: i.tema, imagens: i.img ? [{ src: i.img }] : [] })}<div><b>${e(i.titulo)}</b><span class="mut">${e(i.fonte)}, ${quando(i.quando)}</span></div></a></li>`).join('')}</ul></div>` : espera();
V.avisos = () => DIARIA ? V.jornal() : D ? topo('Avisos', 'Notícias confirmadas por mais do que uma fonte.') + `<div class="w">${convite()}${arr(D.avisos).length ? `<ul class="li duas">${D.avisos.map(aviso).join('')}</ul>` : '<p style="margin-top:24px">Ainda não houve avisos. Quando várias fontes noticiarem o mesmo acontecimento, aparece aqui.</p>'}</div>` : espera();
V.ajustes = () => topo('Ajustes', ativo() ? 'Os avisos estão ligados neste telemóvel.' : 'Os avisos ainda não estão ligados.') + `<div class="w">${convite()}
  <label>O seu nome<input class="in" id="nome" maxlength="30" autocomplete="given-name" value="${e(P.nome)}"></label>
  <h2 style="margin-top:28px">Jornal da manhã</h2><label><input type="checkbox" id="manha" style="width:24px;height:24px;vertical-align:middle;margin-right:8px" ${P.manha ? 'checked' : ''}>Receber “Bom dia!” com as notícias</label>
  <div class="dois"><label>Hora<input class="in" type="time" step="${HORARIA ? 3600 : DIARIA ? 1800 : 900}" id="hora" value="${e(P.hora)}"></label><label>Fuso horário<select class="in" id="fuso"><option value="auto" ${P.auto ? 'selected' : ''}>Igual ao telemóvel</option>${FUSOS.map(([k, t]) => `<option value="${k}" ${!P.auto && k === P.fuso ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div><p class="mut">${DIARIA ? 'Pode chegar até 30 minutos depois da hora escolhida. As notícias são recolhidas uma vez por dia, de manhã.' : HORARIA ? 'Escolha uma hora certa, como 07:00. As notícias são atualizadas de hora a hora.' : 'Pode chegar até 15 minutos depois da hora escolhida.'}</p>
  ${DIARIA ? '' : `<h2 style="margin-top:28px">Avisos importantes</h2><label>Quando avisar<select class="in" id="avisos">${[[3, 'Só o que é muito importante'], [2, 'Notícias importantes'], [1, 'Mais avisos'], [0, 'Nunca']].map(([k, t]) => `<option value="${k}" ${k === P.avisos ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <div class="dois"><label>Silêncio das<input class="in" type="time" id="silencioDe" value="${e(P.silencioDe)}"></label><label>até às<input class="in" type="time" id="silencioAte" value="${e(P.silencioAte)}"></label></div><p class="mut">Nesse período não chega nenhum aviso de notícia. Horas iguais desligam o silêncio.</p>`}
  ${ativo() ? '<div class="row"><button class="bt p" data-a="teste">Enviar aviso de teste</button><button class="bt" data-a="desligar">Desligar avisos</button></div>' : ''}
  <h2 style="margin-top:28px">Fontes</h2>${D ? Object.entries(D.fontes || {}).map(([k, f]) => `<p style="margin:6px 0">${e(k)}: ${f.ok ? 'a funcionar' : '<b>sem resposta</b>'}</p>`).join('') : ''}</div>`;
function artigo(n, tag) {
  const f = arr(n.fontes).map(f => ({ v: f.veiculo || f.fonte, u: f.url || f.link, a: f.angulo || f.titulo })), im = arr(n.imagens), rel = todas().filter(x => x.id !== n.id && x.tema === n.tema).slice(0, 4);
  return `<article><div class="capa">${foto(n, 0, 1)}<div class="gc"><em class="${tag ? 'u' : ''}">${e(tag ? NIV[n.nivel] : n.tema || 'Notícia')}</em><h1>${e(n.titulo)}</h1></div><a class="volta" href="#${tag ? 'avisos' : 'jornal'}" aria-label="Voltar">‹</a></div>
  <div class="w tx">${tag ? `<p class="mut" style="margin:18px 0 0">${quando(n.quando)}</p>` : ''}<p class="lead" style="margin-top:20px">${e(n.texto)}</p>${f[0] ? `<div class="row"><a class="bt p" href="${url(f[0].u)}" target="_blank" rel="noopener">Ler em ${e(f[0].v)}</a>${navigator.share ? `<button class="bt" data-a="partilhar" data-t="${e(n.titulo)}" data-u="${url(f[0].u)}">Partilhar</button>` : ''}</div>` : ''}
  ${im.length > 1 ? `<section class="sec"><h2>Imagens das fontes</h2><div class="gal">${im.map((m, i) => `<a href="${url(m.link)}" target="_blank" rel="noopener">${foto(n, i)}<span>${e(m.fonte)}</span></a>`).join('')}</div></section>` : ''}
  ${n.porque ? `<section class="sec"><h2>Porque é importante</h2><p>${e(n.porque)}</p></section>` : ''}${n.analise ? `<div class="cx"><h2>O que pode acontecer</h2><p class="mut">Análise, não é facto.</p><p style="margin:0">${e(n.analise)}</p></div>` : ''}
  ${arr(n.sabemos).length ? `<section class="sec"><h2>O que já sabemos</h2><ul>${n.sabemos.map(x => `<li>${e(x)}</li>`).join('')}</ul></section>` : ''}${arr(n.naoSabemos).length ? `<section class="sec"><h2>O que falta confirmar</h2><ul>${n.naoSabemos.map(x => `<li>${e(x)}</li>`).join('')}</ul></section>` : ''}
  <section class="sec"><h2>O que diz cada fonte</h2>${f.map(x => `<a class="fo" href="${url(x.u)}" target="_blank" rel="noopener"><b>${e(x.v)}</b>${e(x.a)}</a>`).join('')}</section>
  ${rel.length ? `<section class="sec"><h2>Mais em ${e(n.tema)}</h2><ul class="li">${rel.map(linha).join('')}</ul></section>` : ''}${im.length ? '<p class="mut" style="margin-top:24px">As imagens pertencem aos meios indicados e podem ser de arquivo.</p>' : ''}</div></article>`;
}
function rota() { const h = location.hash.slice(1); if (h.startsWith('aviso-')) return ['aviso', h.slice(6)]; if (h.startsWith('n-')) return ['n', h.slice(2)]; return [V[h] ? h : 'jornal']; }
let ant = '', assin = '';
const assinatura = () => D ? [D.atualizado, D.edicao.gerada, arr(D.avisos)[0]?.id, erro, JSON.stringify(D.edicao.blocos).length].join() : String(erro);
function draw() {
  const [r, id] = rota(), k = r + (id || ''), novo = k !== ant; if (!novo && r === 'ajustes' && $('#v').contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  let h; if (r === 'aviso') { const a = D && arr(D.avisos).find(a => a.id === id); h = a ? artigo(a, true) : D ? V.avisos() : espera(); if (a) ver(a.id); }
  else if (r === 'n') { const n = D && arr(D.edicao.blocos).flatMap(b => arr(b.noticias)).find(n => n.id === id); h = n ? artigo(n) : V.jornal(); } else h = V[r]();
  $('#v').innerHTML = h; document.body.dataset.v = r; carrossel(); document.querySelectorAll('nav a').forEach(a => a.hash === '#' + ({ aviso: 'avisos', n: 'jornal' }[r] || r) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')); if (novo) scrollTo(0, 0); ant = k;
}
addEventListener('hashchange', () => { fecharAlerta(); fecharTV(); draw(); });
const ver = id => { vistos.add(id); LS.set('vistos', [...vistos].slice(-200)); };

// Destaque em ecrã inteiro, com som, quando a app está aberta
let ctx; const prepararSom = () => { try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch { } };
addEventListener('pointerdown', prepararSom);
function som() { if (!ctx || ctx.state !== 'running') return; [[0, 880], [.18, 1175], [.36, 880], [.54, 1175]].forEach(([t, f]) => { const o = ctx.createOscillator(), g = ctx.createGain(), i = ctx.currentTime + t; o.frequency.value = f; g.gain.setValueAtTime(.0001, i); g.gain.exponentialRampToValueAtTime(.35, i + .02); g.gain.exponentialRampToValueAtTime(.0001, i + .17); o.connect(g).connect(ctx.destination); o.start(i); o.stop(i + .18); }); }
function alerta(a) { fecharTV(); $('#al').innerHTML = `${foto(a, 0, 1)}<div><em>Última hora</em><h1 id="alt">${e(a.titulo)}</h1><p>${e(a.texto)}</p><div class="row"><a class="bt p" href="#aviso-${e(a.id)}">Ver notícia</a><button class="bt" data-a="fechar">Agora não</button></div></div>`; $('#al').hidden = false; $('#al a').focus(); ver(a.id); som(); navigator.vibrate?.([300, 120, 300]); }
function fecharAlerta() { $('#al').hidden = true; }

async function carregar() {
  try { const r = await fetch('/api/noticias'); if (!r.ok) throw 0; const n = await r.json(); if (!n.edicao) throw 0; D = n; erro = !navigator.onLine; }
  catch { erro = true; }
  if (D) { const nv = arr(D.avisos).filter(a => !vistos.has(a.id)); if (!jaCarregou) { nv.forEach(a => vistos.add(a.id)); LS.set('vistos', [...vistos]); LS.set('usado', jaCarregou = true); } else { const [r, id] = rota(), a = nv.find(a => P.avisos && a.nivel >= P.avisos && Date.now() - a.quando < 2 * 36e5 && !(r === 'aviso' && id === a.id)); if (a && document.visibilityState === 'visible' && $('#al').hidden && r !== 'aviso') alerta(a); } }
  const as = assinatura(); if (as !== assin || !D) { assin = as; draw(); }
}
const post = async (r, b) => { const x = await fetch('/api/' + r, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), j = await x.json().catch(() => ({})); if (!x.ok) throw new Error(j.erro || 'Não foi possível concluir. Tente outra vez.'); return j; };
const b64 = s => Uint8Array.from(atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function ativar() {
  if (ocupado) return; const pedido = Notification.requestPermission(); ocupado = true; draw(); // o pedido tem de sair logo do toque
  try { if (await pedido !== 'granted') throw new Error('Sem autorização, os avisos não podem chegar.'); const r = reg || await navigator.serviceWorker.ready; chave ||= (await (await fetch('/api/chave')).json()).chave; sub = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(chave) }); await post('subscrever', { sub, prefs: P }); toast('Avisos ligados. Vai receber um de teste.'); await post('teste', { sub }); }
  catch (er) { if (sub) { const s = sub; sub = null; s.unsubscribe?.().catch(() => { }); } toast(er.message || 'Não foi possível ativar.'); }
  ocupado = false; draw();
}
let espG; function guardar(p) { P = { ...P, ...p }; LS.set('prefs', P); clearTimeout(espG); espG = setTimeout(async () => { if (!sub) return toast('Guardado. Falta ativar os avisos.'); try { await post('subscrever', { sub, prefs: P }); toast('Guardado'); } catch (er) { toast(er.message); } }, 600); }
const relogio = () => new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
setInterval(() => { const x = $('#rel'); if (x) x.textContent = relogio(); }, 5000);
// Imagens que falham ou são pequenas demais saem, e fica o fundo desenhado
document.addEventListener('error', ev => { if (ev.target.tagName === 'IMG') falhou(ev.target); }, true);
document.addEventListener('load', ev => { const t = ev.target; if (t.tagName === 'IMG') t.naturalWidth < 200 || t.naturalWidth / t.naturalHeight < 1.15 ? falhou(t) : t.classList.add('ok'); }, true);
const falhou = t => { // tenta a imagem da fonte seguinte; retratos e quadrados costumam ser logótipos ou capas
  const c = t.closest('.ft'), r = c && !c.closest('.gal') ? JSON.parse(c.dataset.r || '[]') : [], s = r.shift(), l = t.nextElementSibling;
  if (s && /^https:/.test(s[0])) { c.dataset.r = JSON.stringify(r); t.src = s[0]; if (l) l.textContent = 'Imagem: ' + s[1]; } else { l?.remove(); t.closest('.gal a')?.remove(); t.remove(); }
};
// Manchetes que passam sozinhas até alguém lhes tocar
const calmo = matchMedia('(prefers-reduced-motion:reduce)'); let carT;
function carrossel() {
  clearInterval(carT); const c = $('#car'); if (!c) return; const n = c.children.length, at = () => Math.round(c.scrollLeft / c.clientWidth);
  c.addEventListener('scroll', () => document.querySelectorAll('.pt button').forEach((b, i) => b.classList.toggle('on', i === at())), { passive: true });
  for (const x of ['pointerdown', 'wheel', 'keydown', 'focusin']) c.addEventListener(x, () => clearInterval(carT), { passive: true });
  if (!calmo.matches) carT = setInterval(() => { if (document.visibilityState === 'visible' && $('#tv').hidden) c.scrollTo({ left: ((at() + 1) % n) * c.clientWidth, behavior: 'smooth' }); }, 6500);
}
// Telejornal: ecrã inteiro com imagem, rodapé e voz
const TV = { l: [], i: 0, pausa: false, voz: LS.get('voz', true), n: 0, t: 0, trava: null };
function abrirTV() { TV.l = todas().slice(0, 20); if (!TV.l.length) return; TV.i = 0; TV.pausa = false; $('#tv').hidden = false; document.body.style.overflow = 'hidden'; navigator.wakeLock?.request('screen').then(w => $('#tv').hidden ? w.release() : TV.trava = w).catch(() => { }); passo(); $('#tv [data-a=tvpausa]').focus(); }
function fecharTV() { if ($('#tv').hidden) return; TV.n++; clearTimeout(TV.t); window.speechSynthesis?.cancel(); $('#tv').hidden = true; $('#tv').innerHTML = ''; document.body.style.overflow = ''; TV.trava?.release().catch(() => { }); TV.trava = null; }
function passo() {
  const n = TV.l[TV.i], eu = ++TV.n; clearTimeout(TV.t); window.speechSynthesis?.cancel(); if (!n) return fecharTV();
  $('#tv').innerHTML = `${foto(n, 0, 1)}<div class="prog">${TV.l.map((_, i) => `<i class="${i < TV.i ? 'f' : i === TV.i ? 'a' : ''}"></i>`).join('')}</div><div class="tvt"><div class="marca"><i>WN</i><div><b>World News 360</b><span>${TV.i + 1} de ${TV.l.length}</span></div></div><button data-a="tvfechar" aria-label="Fechar">✕</button></div>
  <div class="gc"><em>${e(n.bloco)}</em><h2>${e(n.titulo)}</h2><p>${e(n.texto)}</p><span>${quem(n)}</span><div class="ctl"><button data-a="tvant" aria-label="Anterior">‹</button><button data-a="tvpausa">${TV.pausa ? 'Continuar' : 'Pausar'}</button><button data-a="tvseg" aria-label="Seguinte">›</button><button data-a="tvvoz" aria-pressed="${TV.voz}">${TV.voz ? 'Voz ligada' : 'Voz desligada'}</button><a href="#n-${e(n.id)}">Ler mais</a></div></div>`;
  $('#tv').classList.toggle('parado', TV.pausa); if (TV.pausa) return; const segue = () => { if (TV.n === eu && !TV.pausa) { TV.i++; passo(); } }, tempo = 5000 + n.texto.length * 45;
  if (!TV.voz || !('speechSynthesis' in window)) { TV.t = setTimeout(segue, tempo); return; }
  const v = speechSynthesis.getVoices(), voz = v.find(x => x.lang.replace('_', '-') === 'pt-PT') || v.find(x => x.lang.startsWith('pt')), u = new SpeechSynthesisUtterance(n.titulo + '. ' + n.texto); TV.u = u;
  u.lang = voz?.lang || 'pt-PT'; if (voz) u.voice = voz; let falou = false; u.onstart = () => falou = true; u.onend = () => setTimeout(segue, 700); u.onerror = () => { if (TV.n === eu) TV.t = setTimeout(segue, tempo); };
  speechSynthesis.speak(u); TV.t = setTimeout(() => { if (!falou) segue(); }, tempo + 4000); // telemóvel sem voz: avança na mesma
}
document.addEventListener('keydown', ev => { if ($('#tv').hidden) return; if (ev.key === 'Escape') fecharTV(); if (ev.key === 'ArrowRight') { TV.i++; passo(); } if (ev.key === 'ArrowLeft') { TV.i = Math.max(0, TV.i - 1); passo(); } });
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
  if (a === 'ativar') ativar(); if (a === 'atualizar') { await carregar(); if (erro) toast('Sem ligação.'); } if (a === 'fechar') fecharAlerta(); if (a === 'tv') abrirTV(); if (a === 'tvfechar') fecharTV(); if (a === 'tvpausa') { TV.pausa = !TV.pausa; passo(); $('#tv [data-a=tvpausa]')?.focus(); }
  if (a === 'tvseg') { TV.i++; passo(); } if (a === 'tvant') { TV.i = Math.max(0, TV.i - 1); passo(); } if (a === 'tvvoz') { TV.voz = !TV.voz; LS.set('voz', TV.voz); passo(); }
  if (a === 'ir') document.getElementById(b.dataset.i)?.scrollIntoView({ behavior: calmo.matches ? 'auto' : 'smooth' }); if (a === 'slide') { clearInterval(carT); const c = $('#car'); c.scrollTo({ left: b.dataset.i * c.clientWidth, behavior: 'smooth' }); }
  if (a === 'instalar') { instalar?.prompt(); instalar = null; draw(); }
  if (a === 'partilhar') navigator.share({ title: b.dataset.t, url: b.dataset.u }).catch(() => { });
  if (a === 'teste') { b.disabled = true; try { await post('teste', { sub }); toast('Enviado. Deve chegar em segundos.'); } catch (er) { toast(er.message); } b.disabled = false; }
  if (a === 'desligar') { try { await post('cancelar', { sub }); await sub.unsubscribe(); sub = null; toast('Avisos desligados'); } catch (er) { toast(er.message); } draw(); }
});
document.addEventListener('change', ev => { const t = ev.target; if (!t.id || !(t.id in P)) return; if (t.type === 'time' && !t.value) return; if (t.id === 'fuso') { P.auto = t.value === 'auto'; if (P.auto) { seguirFuso(); return guardar({}); } } guardar({ [t.id]: t.type === 'checkbox' ? t.checked : t.id === 'avisos' ? +t.value : t.value.trim() }); });
addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); instalar = ev; draw(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') carregar(); else if (!$('#tv').hidden && !TV.pausa && !TV.voz) { TV.pausa = true; passo(); } });
if (!DIARIA) setInterval(() => { if (document.visibilityState === 'visible') carregar(); }, (HORARIA ? 10 : 3) * 6e4);
draw(); carregar();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', ev => { if (ev.data?.tipo === 'aviso') carregar(); if (ev.data?.tipo === 'ir' && /^#[\w-]*$/.test(ev.data.hash)) { location.hash = ev.data.hash; carregar(); } });
  navigator.serviceWorker.register('/sw.js').then(async () => { reg = await navigator.serviceWorker.ready; if (suporta) { sub = await reg.pushManager.getSubscription(); if (sub && Notification.permission === 'granted') post('subscrever', { sub, prefs: P }).catch(() => { }); } draw(); }).catch(() => { });
}
fetch('/api/chave').then(r => r.json()).then(j => chave = j.chave).catch(() => { });
