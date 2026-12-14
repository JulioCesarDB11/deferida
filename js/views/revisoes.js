// Revisões espaçadas: atrasadas, de hoje, próximas e feitas.
import { html, hoje, addDias, rotuloDia, diffDias } from '../util.js';
import { icon, vazio, confete, pontoDe, toast } from '../ui.js';
import { revisoes, concluirRevisao, adiarRevisao, tituloRevisao, corDisc, nomeDisc, prefs } from '../dominio.js';
import { abrirFormEstudo } from './estudos.js';

export function itemRevisao(r, { compacto = false } = {}) {
  const atraso = !r.feitaEm ? diffDias(r.dataPrevista, hoje()) : 0;
  return html`<div class="item" data-rev="${r.id}">
    <button type="button" class="check ${r.feitaEm ? 'on' : ''}" data-concluir aria-label="${r.feitaEm ? 'Desmarcar revisão' : 'Marcar revisão como feita'}">${icon('check')}</button>
    <div class="corpo">
      <div class="titulo">${tituloRevisao(r)}</div>
      <div class="meta">
        <span><i class="dot" style="background:${corDisc(r.disciplinaId)}"></i> ${nomeDisc(r.disciplinaId)}</span>
        <span>revisão ${r.numero} de ${r.total}</span>
        ${r.feitaEm ? html`<span>feita ${rotuloDia(r.feitaEm)}</span>` : atraso > 0 ? html`<span class="badge fail">${atraso} ${atraso === 1 ? 'dia' : 'dias'} de atraso</span>` : compacto ? '' : html`<span>${rotuloDia(r.dataPrevista)}</span>`}
      </div>
    </div>
    ${r.feitaEm ? '' : html`<button type="button" class="btn ghost sm" data-adiar title="Adiar para amanhã">+1 dia</button>`}
  </div>`;
}

// Liga os cliques de qualquer lista de revisões
export function ligarRevisoes(page) {
  page.addEventListener('click', e => {
    const item = e.target.closest('[data-rev]');
    if (!item) return;
    const id = item.dataset.rev;
    if (e.target.closest('[data-concluir]')) {
      const feita = !e.target.closest('[data-concluir]').classList.contains('on');
      concluirRevisao(id, feita);
      if (feita) {
        confete(...pontoDe(e));
        const r = revisoes().find(x => x.id === id);
        toast('Revisão feita!', { acao: 'Registrar tempo', aoAcao: () => abrirFormEstudo({ disciplinaId: r.disciplinaId, topicoId: r.topicoId || '', assunto: r.assunto || '', tipo: 'revisao' }) });
      }
    } else if (e.target.closest('[data-adiar]')) {
      adiarRevisao(id, 1);
      toast('Revisão adiada para amanhã.');
    }
  });
}

export function render() {
  const hj = hoje(), em7 = addDias(hj, 7);
  const todas = revisoes();
  const pend = todas.filter(r => !r.feitaEm).sort((a, b) => (a.dataPrevista < b.dataPrevista ? -1 : 1));
  const atrasadas = pend.filter(r => r.dataPrevista < hj);
  const deHoje = pend.filter(r => r.dataPrevista === hj);
  const proximas = pend.filter(r => r.dataPrevista > hj && r.dataPrevista <= em7);
  const depois = pend.filter(r => r.dataPrevista > em7);
  const feitas = todas.filter(r => r.feitaEm).sort((a, b) => (a.feitaEm < b.feitaEm ? 1 : -1)).slice(0, 15);
  const iv = (prefs()?.intervalosRevisao || [1, 7, 30]).join(', ');

  const bloco = (titulo, lst, hint = '') => lst.length ? html`
    <article class="card mb"><div class="card-title"><h2>${titulo}</h2><span class="hint">${hint || lst.length}</span></div>
    <div class="lista">${lst.map(r => itemRevisao(r))}</div></article>` : '';

  const proximasPorDia = new Map();
  for (const r of proximas) { if (!proximasPorDia.has(r.dataPrevista)) proximasPorDia.set(r.dataPrevista, []); proximasPorDia.get(r.dataPrevista).push(r); }

  return html`
    <header class="page-head">
      <div><small>Revisões espaçadas · ${iv} dias</small><h1>Revisões</h1>
      <p class="sub">${atrasadas.length + deHoje.length ? html`Para hoje: <b>${atrasadas.length + deHoje.length}</b>${atrasadas.length ? html` (${atrasadas.length} atrasadas)` : ''}.` : 'Nada pendente para hoje.'} Concluir uma revisão reprograma as seguintes a partir da data em que você revisou.</p></div>
    </header>
    ${!todas.length ? html`<article class="card">${vazio('Ainda não há revisões', 'Ao registrar um estudo com "Agendar revisões" marcado, elas aparecem aqui nos dias certos.', html`<button type="button" class="btn primary" data-novo>${icon('plus')}Registrar estudo</button>`)}</article>` : ''}
    ${bloco('Atrasadas', atrasadas)}
    ${bloco('Hoje', deHoje)}
    ${proximas.length ? html`<article class="card mb"><div class="card-title"><h2>Próximos 7 dias</h2><span class="hint">${proximas.length}</span></div>
      ${[...proximasPorDia.entries()].map(([dia, lst]) => html`<div class="grupo-dia"><span>${rotuloDia(dia)}</span><span>${lst.length}</span></div><div class="lista">${lst.map(r => itemRevisao(r, { compacto: true }))}</div>`)}</article>` : ''}
    ${depois.length ? html`<p class="muted" style="margin:0 4px 18px">+ ${depois.length} ${depois.length === 1 ? 'revisão agendada' : 'revisões agendadas'} para depois de ${rotuloDia(em7)}.</p>` : ''}
    ${bloco('Feitas recentemente', feitas, 'últimas 15')}`;
}

export function montar(page) {
  ligarRevisoes(page);
  page.addEventListener('click', e => { if (e.target.closest('[data-novo]')) abrirFormEstudo(); });
}
