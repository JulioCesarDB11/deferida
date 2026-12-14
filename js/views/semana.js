// Kanban semanal: A fazer / Fazendo / Feito, com arrastar (mouse e toque) e pendências da semana anterior.
import * as S from '../store.js';
import { html, $, $$, hoje, addDias, inicioSemana, rotuloSemana, DIAS_CURTOS, fmtMin, parseDuracao, soma } from '../util.js';
import { icon, tag, abrirModal, confirmar, toast, confete, pontoDe, opcoesDisciplinas } from '../ui.js';
import { tarefasDaSemana, pendenciasAntes, trazerPendencias, revisoes } from '../dominio.js';
import { abrirImportarPlano } from './plano.js';

const COLUNAS = [['afazer', 'A fazer'], ['fazendo', 'Fazendo'], ['feito', 'Feito']];
let semana = inicioSemana(hoje());

// Abre o importador; ao importar, o kanban vai para a primeira semana do plano.
export function importarPlano() {
  abrirImportarPlano({
    aoImportar: seg => {
      semana = seg;
      if (location.hash !== '#/semana') location.hash = '#/semana';
    },
  });
}

export function abrirFormTarefa(base = {}) {
  const ed = base.id ? S.obter('tarefas', base.id) : null;
  const t = { titulo: '', disciplinaId: '', dia: null, minutos: '', status: 'afazer', semana: base.semana || semana, ...ed, ...base };
  abrirModal({
    titulo: ed ? 'Editar tarefa' : 'Nova tarefa',
    corpo: html`<div class="form">
      <label class="field"><span>O que fazer</span><input name="titulo" value="${t.titulo}" placeholder="ex.: 40 questões FGV de Processo Civil" required></label>
      <label class="field"><span>Disciplina <small>(opcional)</small></span><select name="disciplinaId">${opcoesDisciplinas(t.disciplinaId, { vazio: 'Nenhuma' })}</select></label>
      <div class="row">
        <label class="field"><span>Dia</span><select name="dia"><option value="">Qualquer dia</option>${DIAS_CURTOS.map((d, i) => html`<option value="${i}" ${t.dia === i ? 'selected' : ''}>${d} · ${addDias(t.semana, i).slice(8)}/${addDias(t.semana, i).slice(5, 7)}</option>`)}</select></label>
        <label class="field"><span>Duração</span><input name="tempo" value="${t.minutos ? fmtMin(t.minutos) : ''}" placeholder="ex.: 1h30"></label>
      </div>
      ${ed ? html`<label class="field"><span>Coluna</span><select name="status">${COLUNAS.map(([k, v]) => html`<option value="${k}" ${t.status === k ? 'selected' : ''}>${v}</option>`)}</select></label>` : ''}
      <p class="erro-msg" data-erro hidden></p>
    </div>`,
    rodape: html`${ed ? html`<button type="button" class="btn ghost esq" data-excluir>${icon('trash')}Excluir</button>` : ''}
      <button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">${ed ? 'Salvar' : 'Adicionar'}</button>`,
    aoMontar: (d, fechar) => {
      if (!ed) setTimeout(() => $('[name=titulo]', d).focus(), 50);
      $('[data-excluir]', d)?.addEventListener('click', async () => {
        fechar();
        if (await confirmar(`"${ed.titulo}" será removida da semana.`, { titulo: 'Excluir tarefa?', ok: 'Excluir', perigo: true })) S.excluir('tarefas', ed.id);
      });
    },
    aoEnviar: f => {
      const erro = msg => { const p = $('[data-erro]', f); p.textContent = msg; p.hidden = false; return false; };
      const minutos = parseDuracao(f.tempo.value);
      if (!f.titulo.value.trim()) return erro('Escreva a tarefa.');
      if (Number.isNaN(minutos)) return erro('Não entendi a duração. Use algo como 1h30 ou 45min.');
      const status = f.status?.value || t.status;
      const novaOrdem = status !== t.status || !ed ? Math.max(0, ...tarefasDaSemana(t.semana).filter(x => x.status === status).map(x => x.ordem || 0)) + 1 : t.ordem;
      S.salvar('tarefas', {
        ...(ed || {}), titulo: f.titulo.value.trim(), disciplinaId: f.disciplinaId.value || null,
        dia: f.dia.value === '' ? null : +f.dia.value, minutos, status, semana: t.semana, ordem: novaOrdem,
      });
      if (!ed && t.semana !== semana) toast(`Adicionada na semana de ${rotuloSemana(t.semana)}.`);
    },
  });
}

function cardTarefa(t) {
  const feito = t.status === 'feito';
  const check = html`<button type="button" class="check ${feito ? 'on' : ''}" data-check aria-label="${feito ? 'Voltar para A fazer' : 'Concluir'}">${icon('check')}</button>`;
  return html`<div class="task ${feito ? 'feito' : ''}" data-tarefa="${t.id}">
    ${t.disciplinaId ? html`<div class="task-top">${tag(t.disciplinaId)}${check}</div><p>${t.titulo}</p>` : html`<div class="task-top"><p>${t.titulo}</p>${check}</div>`}
    <div class="meta"><span>${t.dia != null ? (addDias(t.semana, t.dia) === hoje() ? 'hoje' : DIAS_CURTOS[t.dia]) : ''}</span><span>${t.minutos ? fmtMin(t.minutos) : ''}</span></div>
  </div>`;
}

export function render() {
  const atual = inicioSemana(hoje());
  const ts = tarefasDaSemana(semana);
  const pend = semana === atual ? pendenciasAntes(semana) : [];
  const fimSemana = addDias(semana, 6);
  const revSemana = semana >= atual ? revisoes().filter(r => !r.feitaEm && r.dataPrevista <= fimSemana && (semana > atual ? r.dataPrevista >= semana : true)).length : 0;
  const feitas = ts.filter(t => t.status === 'feito').length;
  const planejado = soma(ts, t => t.minutos);

  return html`
    <header class="page-head">
      <div><small>${semana === atual ? 'Esta semana' : semana < atual ? 'Semana passada' : 'Próxima semana'}</small><h1>Semana</h1>
      <p class="sub">${ts.length ? html`<b>${feitas}</b> de <b>${ts.length}</b> tarefas feitas${planejado ? html` · ${fmtMin(planejado)} planejadas` : ''}.` : 'Planeje a semana: o que estudar, quantas questões, qual simulado.'}</p></div>
      <div class="acoes">
        <div class="semana-nav">
          <button type="button" class="icon-btn" data-sem="-7" aria-label="Semana anterior">${icon('left')}</button>
          <span class="rotulo">${rotuloSemana(semana)}</span>
          <button type="button" class="icon-btn" data-sem="7" aria-label="Próxima semana">${icon('right')}</button>
        </div>
        ${semana !== atual ? html`<button type="button" class="btn sm" data-sem="hoje">Hoje</button>` : ''}
        <button type="button" class="btn" data-importar-plano>${icon('upload')}Importar plano</button>
        <button type="button" class="btn primary" data-nova>${icon('plus')}Tarefa</button>
      </div>
    </header>
    ${pend.length ? html`<div class="aviso"><span class="txt"><b>${pend.length} ${pend.length === 1 ? 'pendência' : 'pendências'}</b> de semanas anteriores.</span><button type="button" class="btn sm primary" data-trazer>Trazer para esta semana</button></div>` : ''}
    <div class="kanban">${COLUNAS.map(([st, nome]) => {
      const lst = ts.filter(t => t.status === st);
      return html`<section class="col">
        <div class="col-head">${nome} <span class="count">${lst.length}</span></div>
        <div class="klist" data-status="${st}">
          ${st === 'afazer' && revSemana ? html`<a class="revisoes-bloco" href="#/revisoes">${icon('repeat')}${revSemana} ${revSemana === 1 ? 'revisão' : 'revisões'} nesta semana</a>` : ''}
          ${lst.map(cardTarefa)}
        </div>
        ${st === 'afazer' ? html`<button type="button" class="add-task" data-nova>${icon('plus')}Adicionar</button>` : ''}
      </section>`;
    })}</div>`;
}

export function montar(page) {
  let arrastou = false;
  page.addEventListener('click', e => {
    if (arrastou) { arrastou = false; return; }
    const sem = e.target.closest('[data-sem]')?.dataset.sem;
    if (sem) { semana = sem === 'hoje' ? inicioSemana(hoje()) : addDias(semana, +sem); return redesenhar(page); }
    if (e.target.closest('[data-nova]')) return abrirFormTarefa({ semana });
    if (e.target.closest('[data-importar-plano]')) return importarPlano();
    if (e.target.closest('[data-trazer]')) { trazerPendencias(semana); return toast('Pendências trazidas para esta semana.'); }
    const card = e.target.closest('[data-tarefa]');
    if (!card) return;
    const t = S.obter('tarefas', card.dataset.tarefa);
    if (e.target.closest('[data-check]')) {
      const feito = t.status !== 'feito';
      mover(t, feito ? 'feito' : 'afazer');
      if (feito) confete(...pontoDe(e));
      return;
    }
    abrirFormTarefa({ id: t.id });
  });
  page.addEventListener('contextmenu', e => { if (e.target.closest('.task')) e.preventDefault(); });
  ligarArraste(page, () => { arrastou = true; setTimeout(() => { arrastou = false; }, 0); });
}

function redesenhar(page) { page.innerHTML = render(); }

function mover(t, status) {
  const ordem = Math.max(0, ...tarefasDaSemana(t.semana).filter(x => x.status === status).map(x => x.ordem || 0)) + 1;
  S.salvar('tarefas', { ...t, status, ordem });
}

/* ---------- Arrastar e soltar (Pointer Events) ---------- */
function ligarArraste(page, aoArrastar) {
  let d = null;

  const bloquearRolagem = e => { if (d?.ativo) e.preventDefault(); };
  document.addEventListener('touchmove', bloquearRolagem, { passive: false });

  page.addEventListener('pointerdown', e => {
    const card = e.target.closest('.task');
    if (!card || e.target.closest('button') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    d = { card, id: card.dataset.tarefa, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, toque: e.pointerType !== 'mouse', ativo: false };
    if (d.toque) d.timer = setTimeout(() => d && iniciar(), 260);
  });

  function iniciar() {
    const r = d.card.getBoundingClientRect();
    d.dx = d.x0 - r.left; d.dy = d.y0 - r.top;
    d.ghost = d.card.cloneNode(true);
    d.ghost.classList.add('fantasma');
    d.ghost.style.width = r.width + 'px';
    d.ghost.style.left = '0px'; d.ghost.style.top = '0px';
    document.body.append(d.ghost);
    d.ph = document.createElement('div');
    d.ph.className = 'placeholder';
    d.ph.style.height = r.height + 'px';
    d.card.after(d.ph);
    d.card.classList.add('origem');
    d.card.style.display = 'none';
    // o "snap" do carrossel de colunas (celular) desfaz a rolagem automática nas bordas
    d.kanban = page.querySelector('.kanban');
    d.kanban.style.scrollSnapType = 'none';
    d.ativo = true;
    document.body.classList.add('arrastando');
    navigator.vibrate?.(15);
    posicionar();
    d.raf = requestAnimationFrame(rolarBordas);
  }

  function posicionar() {
    d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px) rotate(2deg)`;
    d.ghost.style.visibility = 'hidden';
    const alvo = document.elementFromPoint(d.x, d.y);
    d.ghost.style.visibility = '';
    const lista = alvo?.closest('.klist') || alvo?.closest('.col')?.querySelector('.klist');
    if (!lista || !page.contains(lista)) return;
    const cards = [...lista.querySelectorAll('.task:not(.origem)')];
    const antes = cards.find(c => { const r = c.getBoundingClientRect(); return d.y < r.top + r.height / 2; });
    if (antes) { if (antes.previousElementSibling !== d.ph) lista.insertBefore(d.ph, antes); }
    else if (lista.lastElementChild !== d.ph) lista.append(d.ph);
  }

  function rolarBordas() {
    if (!d?.ativo) return;
    const m = 60, v = 12;
    if (d.y < m) scrollBy(0, -v); else if (d.y > innerHeight - m - 80) scrollBy(0, v);
    const k = d.kanban;
    if (k.scrollWidth > k.clientWidth) {
      if (d.x < m) k.scrollLeft -= v; else if (d.x > innerWidth - m) k.scrollLeft += v;
    }
    posicionar();
    d.raf = requestAnimationFrame(rolarBordas);
  }

  const aoMover = e => {
    if (!d) return;
    d.x = e.clientX; d.y = e.clientY;
    const dist = Math.hypot(d.x - d.x0, d.y - d.y0);
    if (!d.ativo) {
      if (d.toque) { if (dist > 10) cancelar(); }
      else if (dist > 6) iniciar();
      return;
    }
    posicionar();
  };

  function cancelar() {
    if (!d) return;
    clearTimeout(d.timer);
    cancelAnimationFrame(d.raf);
    d.ghost?.remove();
    d.ph?.remove();
    if (d.card) { d.card.style.display = ''; d.card.classList.remove('origem'); }
    if (d.kanban) d.kanban.style.scrollSnapType = '';
    document.body.classList.remove('arrastando');
    d = null;
  }

  function soltar() {
    const lista = d.ph.parentElement;
    const id = d.id, x = d.x, y = d.y;
    const status = lista?.dataset.status;
    const ordem = lista ? [...lista.children].map(c => (c === d.ph ? id : c.classList.contains('task') && !c.classList.contains('origem') ? c.dataset.tarefa : null)).filter(Boolean) : [];
    cancelar();
    aoArrastar();
    if (!status) return;
    const t = S.obter('tarefas', id);
    const pares = ordem.map((tid, i) => {
      const x = S.obter('tarefas', tid);
      return x && (x.ordem !== i + 1 || (tid === id && x.status !== status)) ? ['tarefas', { ...x, ordem: i + 1, status: tid === id ? status : x.status }] : null;
    }).filter(Boolean);
    S.salvarVarios(pares);
    if (status === 'feito' && t.status !== 'feito') confete(x, y);
  }

  const fim = () => { if (!d) return; if (d.ativo) soltar(); else cancelar(); };
  addEventListener('pointermove', aoMover);
  addEventListener('pointerup', fim);
  addEventListener('pointercancel', fim);

  // a página é recriada a cada mudança: remove os ouvintes globais quando ela sai da tela
  const obs = new MutationObserver(() => {
    if (!page.isConnected) {
      cancelar();
      document.removeEventListener('touchmove', bloquearRolagem);
      removeEventListener('pointermove', aoMover);
      removeEventListener('pointerup', fim);
      removeEventListener('pointercancel', fim);
      obs.disconnect();
    }
  });
  obs.observe(document.getElementById('view'), { childList: true });
}
