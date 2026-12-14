// Ciclo de estudos: roda de disciplinas com horas por volta + pomodoro.
import * as S from '../store.js';
import { html, $, fmtMin, pct } from '../util.js';
import { icon, abrirModal, confirmar, toast, confete } from '../ui.js';
import { ciclo, progressoCiclo, pularNoCiclo, fecharVolta, calcularCiclo, disciplinasPorBloco, corDisc, nomeDisc, pesoDisciplina } from '../dominio.js';
import { donut, barra } from '../charts.js';
import { widget } from '../pomodoro.js';
import { abrirFormEstudo } from './estudos.js';

// Cartão "agora" (também usado no Início)
export function cartaoCiclo() {
  const p = progressoCiclo();
  if (!p || !p.itens.length) return html`<div class="vazio"><strong>Ciclo vazio</strong><p>Monte o ciclo com as disciplinas que quer estudar.</p><a class="btn primary" href="#/ciclo">Montar ciclo</a></div>`;
  const it = p.item;
  return html`
    <div class="ciclo-agora">
      ${donut(p.itens.map((x, i) => ({ total: x.minutos, feito: x.feito, cor: corDisc(x.disciplinaId), destaque: i === p.atual })), { centro: `${pct(p.feito, p.total)}%`, legenda: `volta ${p.volta}` })}
      <div class="ciclo-info">
        ${p.completo ? html`<div class="eyebrow">volta completa</div><h3>Ciclo fechado!</h3>
          <p class="muted">Você cumpriu as ${fmtMin(p.total)} desta volta.</p>
          <div class="pomo"><button type="button" class="btn primary sm" data-fechar-volta>Começar volta ${p.volta + 1}</button></div>`
        : html`<div class="eyebrow">agora</div><h3>${nomeDisc(it.disciplinaId)}</h3>
          <p class="muted">${fmtMin(it.feito)} de ${fmtMin(it.minutos)} nesta volta</p>
          ${widget(it.disciplinaId)}
          <div class="acoes" style="margin-top:10px">
            <button type="button" class="btn sm soft" data-registrar-ciclo="${it.disciplinaId}">${icon('plus')}Registrar</button>
            <button type="button" class="btn sm ghost" data-pular>${icon('skip')}Pular</button>
          </div>`}
      </div>
    </div>`;
}

// Cliques do cartão (Início e Ciclo)
export function ligarCiclo(page) {
  page.addEventListener('click', async e => {
    if (e.target.closest('[data-pular]')) { pularNoCiclo(); return; }
    const reg = e.target.closest('[data-registrar-ciclo]');
    if (reg) return abrirFormEstudo({ disciplinaId: reg.dataset.registrarCiclo });
    if (e.target.closest('[data-fechar-volta]')) {
      fecharVolta();
      confete();
      toast('Nova volta começando. Bora!');
    }
  });
}

/* ---------- Configurar o ciclo ---------- */
function abrirConfig() {
  const c = ciclo();
  const itens = new Map(c.itens.map(i => [i.disciplinaId, { ...i }]));
  for (const b of disciplinasPorBloco()) for (const d of b.disciplinas) if (!itens.has(d.id)) itens.set(d.id, { disciplinaId: d.id, dificuldade: 3, incluido: false, minutos: 0 });
  let total = c.totalMin || 1800;

  const linhas = () => calcularCiclo([...itens.values()], total);
  const corpoLinhas = () => {
    const calc = new Map(linhas().map(i => [i.disciplinaId, i]));
    return html`${disciplinasPorBloco().map(b => html`
      <div class="grupo-dia"><span>${b.nome}</span><span>peso ${b.disciplinas.length ? fmtPeso(pesoDisciplina(b.disciplinas[0].id)) : ''}</span></div>
      ${b.disciplinas.map(d => { const it = itens.get(d.id), cl = calc.get(d.id); return html`
        <div class="cfg-ciclo">
          <input type="checkbox" data-inc="${d.id}" ${it.incluido !== false ? 'checked' : ''} aria-label="Incluir ${d.nome}">
          <span class="nome" style="font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis"><i class="dot" style="background:${d.cor}"></i> ${d.nome}</span>
          <span class="dif" role="group" aria-label="Dificuldade">${[1, 2, 3, 4, 5].map(n => html`<button type="button" class="${it.dificuldade === n ? 'on' : ''}" data-dif="${d.id}" data-n="${n}" title="Dificuldade ${n}">${n}</button>`)}</span>
          <span class="h">${it.incluido !== false ? fmtMin(cl.minutos) : '—'}</span>
        </div>`; })}`)}`;
  };

  abrirModal({
    titulo: 'Montar ciclo',
    largo: true,
    corpo: html`<div class="form">
      <p class="muted-p">As horas de cada disciplina saem do <b>peso no edital</b> (questões do bloco ÷ disciplinas do bloco) vezes a <b>dificuldade</b> que você sente nela (1 = tranquila, 5 = difícil).</p>
      <label class="field"><span>Horas por volta do ciclo</span><input type="number" name="total" min="5" max="200" step="1" value="${total / 60}" inputmode="numeric"></label>
      <div data-linhas>${corpoLinhas()}</div>
      <label class="checkline"><input type="checkbox" name="zerar"><span>Recomeçar a volta do zero<small>Senão, o que você já estudou nesta volta continua contando.</small></span></label>
    </div>`,
    rodape: html`<button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar ciclo</button>`,
    aoMontar: d => {
      const redesenhar = () => { $('[data-linhas]', d).innerHTML = corpoLinhas(); };
      d.addEventListener('click', e => {
        const b = e.target.closest('[data-dif]');
        if (b) { itens.get(b.dataset.dif).dificuldade = +b.dataset.n; redesenhar(); }
      });
      d.addEventListener('change', e => {
        if (e.target.dataset.inc) { itens.get(e.target.dataset.inc).incluido = e.target.checked; redesenhar(); }
        if (e.target.name === 'total') { total = Math.max(5, +e.target.value || 30) * 60; redesenhar(); }
      });
    },
    aoEnviar: f => {
      const novos = linhas();
      if (!novos.some(i => i.incluido !== false)) { toast('Inclua pelo menos uma disciplina.', { erro: true }); return false; }
      // mantém a ordem atual e acrescenta as novas no fim
      const ordem = [...c.itens.map(i => i.disciplinaId), ...novos.map(i => i.disciplinaId).filter(id => !c.itens.some(i => i.disciplinaId === id))];
      const porId = new Map(novos.map(i => [i.disciplinaId, i]));
      S.salvar('config', { ...c, totalMin: total, itens: ordem.map(id => porId.get(id)).filter(Boolean), ...(f.zerar.checked ? { inicioVolta: Date.now(), cursor: 0 } : {}) });
      toast('Ciclo salvo.');
    },
  });
}
const fmtPeso = n => (Number.isInteger(n) ? n : n.toFixed(1).replace('.', ','));

function moverItem(id, delta) {
  const c = ciclo();
  const ativos = c.itens.filter(i => i.incluido !== false && i.minutos > 0);
  const i = ativos.findIndex(x => x.disciplinaId === id), j = i + delta;
  if (i < 0 || j < 0 || j >= ativos.length) return;
  [ativos[i], ativos[j]] = [ativos[j], ativos[i]];
  const inativos = c.itens.filter(x => !(x.incluido !== false && x.minutos > 0));
  S.salvar('config', { ...c, itens: [...ativos, ...inativos] });
}

export function render() {
  const p = progressoCiclo();
  return html`
    <header class="page-head">
      <div><small>Volta ${p?.volta || 1} · ${fmtMin(p?.total || 0)} por volta</small><h1>Ciclo de estudos</h1>
      <p class="sub">Estude sempre a próxima disciplina da roda. Faltou um dia? Nada se perde: o ciclo continua de onde parou. Todo estudo registrado conta para a disciplina dele.</p></div>
      <div class="acoes"><button type="button" class="btn" data-config>${icon('settings')}Montar ciclo</button></div>
    </header>
    <section class="grid g-12">
      <article class="card">${cartaoCiclo()}</article>
      <article class="card">
        <div class="card-title"><h2>Ordem da roda</h2><span class="hint">${p ? `${fmtMin(p.feito)} de ${fmtMin(p.total)}` : ''}</span></div>
        ${p?.itens.length ? html`<div class="ciclo-lista">${p.itens.map((x, i) => {
          const feito = x.feito >= x.minutos;
          return html`<div class="ciclo-item ${i === p.atual ? 'atual' : ''} ${feito ? 'feito' : ''}">
            <span class="ciclo-num">${feito ? icon('check') : i + 1}</span>
            <span class="nome"><i class="dot" style="background:${corDisc(x.disciplinaId)}"></i> ${nomeDisc(x.disciplinaId)}</span>
            ${barra(x.feito, { max: x.minutos, cor: corDisc(x.disciplinaId) })}
            <span class="h">${fmtMin(x.feito)} / ${fmtMin(x.minutos)}</span>
            <span class="mover"><button type="button" class="icon-btn" data-mover="${x.disciplinaId}" data-d="-1" aria-label="Subir" ${i === 0 ? 'disabled' : ''}>${icon('left', 'rot90')}</button><button type="button" class="icon-btn" data-mover="${x.disciplinaId}" data-d="1" aria-label="Descer" ${i === p.itens.length - 1 ? 'disabled' : ''}>${icon('right', 'rot90')}</button></span>
          </div>`;
        })}</div>` : ''}
        ${p && !p.completo && p.feito > 0 ? html`<div style="margin-top:14px;text-align:right"><button type="button" class="btn sm ghost" data-fechar-cedo>Fechar volta agora</button></div>` : ''}
      </article>
    </section>`;
}

export function montar(page) {
  ligarCiclo(page);
  page.addEventListener('click', async e => {
    if (e.target.closest('[data-config]')) return abrirConfig();
    const m = e.target.closest('[data-mover]');
    if (m) return moverItem(m.dataset.mover, +m.dataset.d);
    if (e.target.closest('[data-fechar-cedo]') && await confirmar('A próxima volta começa zerada; o que ficou pendente nesta não passa para a próxima.', { titulo: 'Fechar a volta agora?', ok: 'Fechar volta' })) {
      fecharVolta();
      toast('Nova volta começando.');
    }
  });
}
