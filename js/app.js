// Inicialização, rotas (#/tela) e moldura do app.
import * as S from './store.js';
import * as Sync from './sync.js';
import * as Pomo from './pomodoro.js';
import * as Tema from './tema.js';
import { semearTudo } from './seed.js';
import { html, $, $$, fmtData } from './util.js';
import { icon, abrirModal, toast } from './ui.js';
import { proximaEtapa, revisoesPendentes, nomeDisc } from './dominio.js';
import * as Inicio from './views/inicio.js';
import * as Estudos from './views/estudos.js';
import * as Revisoes from './views/revisoes.js';
import * as Simulados from './views/simulados.js';
import * as Semana from './views/semana.js';
import * as Ciclo from './views/ciclo.js';
import * as Edital from './views/edital.js';
import * as Ajustes from './views/ajustes.js';

const ROTAS = {
  inicio: { nome: 'Início', icone: 'home', view: Inicio },
  semana: { nome: 'Semana', icone: 'board', view: Semana },
  estudos: { nome: 'Estudos', icone: 'book', view: Estudos },
  revisoes: { nome: 'Revisões', icone: 'repeat', view: Revisoes },
  simulados: { nome: 'Simulados', icone: 'target', view: Simulados },
  ciclo: { nome: 'Ciclo', icone: 'cycle', view: Ciclo },
  edital: { nome: 'Edital', icone: 'list', view: Edital },
  ajustes: { nome: 'Ajustes', icone: 'settings', view: Ajustes },
};

let atual = { nome: 'inicio', params: [] };
const main = $('#view');

function desenhar() {
  const { view } = ROTAS[atual.nome];
  const page = document.createElement('div');
  page.className = 'page page-' + atual.nome;
  page.innerHTML = view.render(atual.params);
  main.replaceChildren(page);
  view.montar?.(page, atual.params);
  Pomo.atualizar();
}

function rotear() {
  const [nome, ...params] = location.hash.replace(/^#\/?/, '').split('/');
  const novo = ROTAS[nome] ? nome : 'inicio';
  const mudou = novo !== atual.nome;
  atual = { nome: novo, params };
  marcarNav();
  desenhar();
  if (mudou) { scrollTo(0, 0); main.focus({ preventScroll: true }); }
}

function marcarNav() {
  $$('[data-rota]').forEach(a => a.classList.toggle('ativo', a.dataset.rota === atual.nome));
}

function montarNav() {
  const pend = revisoesPendentes().length;
  $('#nav').innerHTML = html`${Object.entries(ROTAS).map(([id, r]) => html`
    <a href="#/${id}" data-rota="${id}">${icon(r.icone)}${r.nome}${id === 'revisoes' && pend ? html`<span class="badge-n">${pend}</span>` : ''}</a>`)}`;
  marcarNav();
}

function montarContagem() {
  const e = proximaEtapa();
  $('#contagem-lateral').innerHTML = e
    ? html`<small>${e.nome}</small><div><strong>${e.dias}</strong> <span>${e.dias === 1 ? 'dia' : 'dias'}</span></div><div class="quando">${fmtData(e.data)} às ${e.hora}</div>`
    : html`<small>Prova</small><div class="quando">Cadastre a data em Ajustes</div>`;
}

const TXT_SYNC = {
  'sem-config': ['cloud-off', 'Só neste aparelho'],
  desligado: ['cloud-off', 'Conectar Drive'],
  'precisa-login': ['cloud', 'Sincronizar'],
  sincronizando: ['cloud', 'Sincronizando…'],
  ok: ['cloud', 'Sincronizado'],
  erro: ['cloud-off', 'Erro ao sincronizar'],
};
function montarSync() {
  const st = Sync.status();
  const [ic, txt] = TXT_SYNC[st.status] || TXT_SYNC.desligado;
  for (const b of [$('#sync-lateral'), $('#sync-topo')]) {
    b.dataset.s = st.status;
    b.innerHTML = html`${icon(ic)}<span>${txt}</span>`;
    b.title = st.erro || (st.ultima ? 'Última sincronização: ' + new Date(st.ultima).toLocaleString('pt-BR') : '');
  }
}
function montarTemaBtns() {
  const escuro = Tema.aparencia().modo === 'escuro';
  for (const b of document.querySelectorAll('[data-acao="tema"]')) {
    b.innerHTML = icon(escuro ? 'sun' : 'moon');
    const rotulo = escuro ? 'Usar tema claro' : 'Usar tema escuro';
    b.title = rotulo;
    b.setAttribute('aria-label', rotulo);
  }
}

async function cliqueSync() {
  const st = Sync.status();
  if (!st.configurado || st.status === 'desligado') { location.hash = '#/ajustes'; return; }
  const ok = await Sync.conectarESincronizar();
  const depois = Sync.status();
  if (!ok && depois.erro) toast(depois.erro, { erro: true });
  else if (depois.status === 'erro') toast(depois.erro, { erro: true });
}

export function abrirAcoesRapidas() {
  const { fechar } = abrirModal({
    titulo: 'Registrar',
    corpo: html`<div class="acoes-rapidas">
      <button type="button" data-q="estudo"><span class="ico">${icon('book')}</span><span>Registrar estudo<small>Tempo, questões e tópico do edital</small></span></button>
      <button type="button" data-q="simulado"><span class="ico">${icon('target')}</span><span>Lançar simulado<small>Acertos por bloco, com o corte do edital</small></span></button>
      <button type="button" data-q="tarefa"><span class="ico">${icon('board')}</span><span>Nova tarefa da semana<small>Vai para a coluna "A fazer"</small></span></button>
      <button type="button" data-q="plano"><span class="ico">${icon('upload')}</span><span>Importar plano de estudos<small>Cole o cronograma e ele vira tarefas na semana</small></span></button>
    </div>`,
    aoMontar: d => d.addEventListener('click', e => {
      const q = e.target.closest('[data-q]')?.dataset.q;
      if (!q) return;
      fechar();
      if (q === 'estudo') Estudos.abrirFormEstudo();
      else if (q === 'simulado') Simulados.abrirFormSimulado();
      else if (q === 'plano') Semana.importarPlano();
      else Semana.abrirFormTarefa();
    }),
  });
}

function abrirMais() {
  abrirModal({
    titulo: 'Seções',
    corpo: html`<div class="acoes-rapidas">${Object.entries(ROTAS).filter(([id]) => !['inicio', 'semana', 'simulados'].includes(id)).map(([id, r]) => html`
      <a href="#/${id}" data-fechar><span class="ico">${icon(r.icone)}</span><span>${r.nome}</span></a>`)}</div>`,
  });
}

async function boot() {
  await S.carregar();
  semearTudo();
  S.configurar({ alterouLocal: Sync.agendar, erro: err => toast(err.message, { erro: true }) });

  montarNav();
  montarContagem();
  montarSync();
  Sync.aoMudarStatus(montarSync);
  $('#sync-lateral').addEventListener('click', cliqueSync);
  $('#sync-topo').addEventListener('click', cliqueSync);
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-acao]')?.dataset.acao;
    if (a === 'registrar') abrirAcoesRapidas();
    else if (a === 'mais') abrirMais();
    else if (a === 'tema') Tema.alternarModo();
  });
  montarTemaBtns();
  document.addEventListener('aparencia', montarTemaBtns);

  Pomo.init({
    terminouFoco: (discId, min) => toast(`Foco de ${min}min concluído${discId ? ` em ${nomeDisc(discId)}` : ''}! Hora da pausa.`, {
      acao: 'Registrar', aoAcao: () => Estudos.abrirFormEstudo({ disciplinaId: discId || '', minutos: min }),
    }),
  });

  S.aoMudar(cols => {
    if (cols.has('revisoes')) montarNav();
    if (cols.has('config')) montarContagem();
    desenhar();
  });
  addEventListener('hashchange', rotear);
  rotear();

  // Virada do dia / volta ao app: atualiza datas e contagem
  let dia = new Date().toDateString();
  const verificarDia = () => {
    if (new Date().toDateString() !== dia) { dia = new Date().toDateString(); montarNav(); montarContagem(); desenhar(); }
  };
  setInterval(verificarDia, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) verificarDia(); });

  Sync.init();
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Service worker não registrado', err));
  }
}

boot().catch(err => {
  console.error(err);
  main.innerHTML = html`<div class="vazio"><strong>Algo deu errado ao abrir.</strong><p>${err.message || err}</p></div>`;
});
