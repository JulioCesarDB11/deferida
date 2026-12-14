// Edital verticalizado: tópicos do Anexo I por disciplina, teoria vista, desempenho e importação.
import * as S from '../store.js';
import { html, $, fmtMin, pct, norm, rotuloDia } from '../util.js';
import { icon, abrirModal, confirmar, toast, opcoesDisciplinas, vazio, confete, pontoDe } from '../ui.js';
import { prova, disciplinasPorBloco, topicosDe, statsTopicos, topicoFraco, revisoes } from '../dominio.js';
import { barra } from '../charts.js';
import { abrirFormEstudo } from './estudos.js';

const ui = { busca: '', status: 'todos', abertos: new Set(), detalhes: new Set() };

const FILTROS = { todos: 'Todos', pendentes: 'Teoria pendente', vistos: 'Teoria vista', fracos: 'Pontos fracos (< 60%)', semQuestoes: 'Sem questões' };

function passa(t, st) {
  if (ui.busca && !norm(`${t.codigo} ${t.titulo} ${t.detalhe}`).includes(norm(ui.busca))) return false;
  switch (ui.status) {
    case 'pendentes': return !t.teoria;
    case 'vistos': return t.teoria;
    case 'fracos': return topicoFraco(st);
    case 'semQuestoes': return !st?.questoes;
    default: return true;
  }
}

function linhaTopico(t, st, revPend) {
  const aberto = ui.detalhes.has(t.id);
  const acerto = st?.questoes ? pct(st.acertos, st.questoes) : null;
  return html`<div class="topico ${t.teoria ? 'visto' : ''} ${aberto ? 'aberto' : ''}" data-topico="${t.id}">
    <button type="button" class="check ${t.teoria ? 'on' : ''}" data-teoria aria-label="${t.teoria ? 'Desmarcar teoria vista' : 'Marcar teoria como vista'}" title="Teoria vista">${icon('check')}</button>
    <div class="txt" data-abrir>
      <div class="tt"><span class="cod">${t.codigo}.</span>${t.titulo}</div>
      ${t.detalhe ? html`<div class="det">${t.detalhe}</div>` : ''}
      ${st || revPend ? html`<div class="chips-st">
        ${st?.questoes ? html`<span class="badge ${topicoFraco(st) ? 'fail' : acerto >= 80 ? 'ok' : 'neutro'}">${st.questoes} questões · ${acerto}%</span>` : ''}
        ${st?.minutos ? html`<span class="badge neutro">${fmtMin(st.minutos)}</span>` : ''}
        ${st?.ultimo ? html`<span class="badge neutro">último: ${rotuloDia(st.ultimo)}</span>` : ''}
        ${revPend ? html`<span class="badge rosa">${revPend} ${revPend === 1 ? 'revisão' : 'revisões'} a fazer</span>` : ''}
      </div>` : ''}
    </div>
    <div class="acoes-t">
      <button type="button" class="icon-btn" data-estudar title="Registrar estudo deste tópico" aria-label="Registrar estudo">${icon('plus')}</button>
      <button type="button" class="icon-btn" data-editar title="Editar tópico" aria-label="Editar tópico">${icon('edit')}</button>
    </div>
  </div>`;
}

export function render() {
  const p = prova();
  const stats = statsTopicos();
  const revPend = new Map();
  for (const r of revisoes()) if (!r.feitaEm && r.topicoId) revPend.set(r.topicoId, (revPend.get(r.topicoId) || 0) + 1);
  const blocos = disciplinasPorBloco().map(b => ({ ...b, disciplinas: b.disciplinas.map(d => ({ d, ts: topicosDe(d.id) })) }));
  const todos = blocos.flatMap(b => b.disciplinas.flatMap(x => x.ts));
  const vistos = todos.filter(t => t.teoria).length;
  const filtrando = ui.busca || ui.status !== 'todos';
  let achados = 0;

  const corpo = blocos.map(b => html`
    <h2 class="grupo-dia" style="margin:22px 4px 10px">${b.nome}</h2>
    ${b.disciplinas.map(({ d, ts }) => {
      const vis = ts.filter(t => passa(t, stats.get(t.id)));
      achados += vis.length;
      if (filtrando && !vis.length) return '';
      const v = ts.filter(t => t.teoria).length;
      const aberto = ui.abertos.has(d.id) || (ui.busca && vis.length);
      let grupo = null;
      return html`<details class="disc" data-disc="${d.id}" ${aberto ? 'open' : ''}>
        <summary>
          <i class="dot" style="background:${d.cor}"></i>
          <span class="nome">${d.nome}<small>${v} de ${ts.length} com teoria vista${filtrando ? ` · ${vis.length} no filtro` : ''}</small></span>
          ${barra(v, { max: ts.length || 1, cor: d.cor })}
          <b>${pct(v, ts.length)}%</b>
          ${icon('down')}
        </summary>
        <div class="topicos">${vis.length ? vis.map(t => {
          const cab = t.grupo && t.grupo !== grupo ? html`<div class="grupo-edital">${t.grupo}</div>` : '';
          grupo = t.grupo;
          return html`${cab}${linhaTopico(t, stats.get(t.id), revPend.get(t.id))}`;
        }) : html`<p class="muted" style="padding:14px 6px">Nenhum tópico. Use "Importar tópicos" para colar o conteúdo desta disciplina.</p>`}</div>
      </details>`;
    })}`);

  return html`
    <header class="page-head">
      <div><small>Anexo I · ${p.sigla} ${p.banca}</small><h1>Edital verticalizado</h1>
      <p class="sub"><b>${vistos}</b> de <b>${todos.length}</b> tópicos com teoria vista (${pct(vistos, todos.length)}%). Marque o círculo quando terminar a teoria; questões e revisões entram sozinhas pelos estudos registrados.</p></div>
      <div class="acoes"><button type="button" class="btn" data-importar>${icon('upload')}Importar tópicos</button></div>
    </header>
    <section class="resumo-blocos" style="margin-bottom:18px">${blocos.map(b => {
      const ts = b.disciplinas.flatMap(x => x.ts), v = ts.filter(t => t.teoria).length;
      return html`<article class="card"><div class="card-title"><h2>${b.nome}</h2><span class="hint">${v}/${ts.length}</span></div>${barra(v, { max: ts.length || 1 })}<p class="muted" style="font-size:12.5px;margin-top:8px">${b.disciplinas.length} disciplinas · ${pct(v, ts.length)}% visto</p></article>`;
    })}</section>
    <div class="filtros">
      <label class="busca"><span class="sr">Buscar</span>${icon('search')}<input type="search" data-busca value="${ui.busca}" placeholder="Buscar no edital (ex.: improbidade, súmula vinculante)"></label>
      <select data-status aria-label="Filtro">${Object.entries(FILTROS).map(([k, v]) => html`<option value="${k}" ${ui.status === k ? 'selected' : ''}>${v}</option>`)}</select>
    </div>
    ${filtrando && !achados ? html`<article class="card">${vazio('Nada encontrado', 'Tente outra palavra ou outro filtro.')}</article>` : corpo}`;
}

export function montar(page) {
  page.addEventListener('click', e => {
    if (e.target.closest('[data-importar]')) return abrirImportar();
    const row = e.target.closest('[data-topico]');
    if (!row) return;
    const t = S.obter('topicos', row.dataset.topico);
    if (e.target.closest('[data-teoria]')) {
      S.salvar('topicos', { ...t, teoria: !t.teoria });
      if (!t.teoria) confete(...pontoDe(e));
    } else if (e.target.closest('[data-estudar]')) {
      abrirFormEstudo({ disciplinaId: t.disciplinaId, topicoId: t.id });
    } else if (e.target.closest('[data-editar]')) {
      abrirEditar(t);
    } else if (e.target.closest('[data-abrir]') && t.detalhe) {
      ui.detalhes.has(t.id) ? ui.detalhes.delete(t.id) : ui.detalhes.add(t.id);
      row.classList.toggle('aberto');
    }
  });
  page.addEventListener('toggle', e => {
    const d = e.target.closest?.('[data-disc]');
    if (d) d.open ? ui.abertos.add(d.dataset.disc) : ui.abertos.delete(d.dataset.disc);
  }, true);
  let timer;
  page.addEventListener('input', e => {
    if (!e.target.matches('[data-busca]')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { ui.busca = e.target.value.trim(); redesenhar(page); }, 200);
  });
  page.addEventListener('change', e => {
    if (e.target.matches('[data-status]')) { ui.status = e.target.value; redesenhar(page); }
  });
}

function redesenhar(page) {
  const foco = document.activeElement?.matches?.('[data-busca]');
  const pos = foco ? document.activeElement.selectionStart : null;
  page.innerHTML = render();
  if (foco) { const i = $('[data-busca]', page); i.focus(); i.setSelectionRange(pos, pos); }
}

function abrirEditar(t) {
  abrirModal({
    titulo: 'Editar tópico',
    corpo: html`<div class="form">
      <div class="row"><label class="field"><span>Código</span><input name="codigo" value="${t.codigo}"></label><span></span></div>
      <label class="field"><span>Título</span><input name="titulo" value="${t.titulo}" required></label>
      <label class="field"><span>Detalhe</span><textarea name="detalhe" rows="5">${t.detalhe || ''}</textarea></label>
    </div>`,
    rodape: html`<button type="button" class="btn ghost esq" data-excluir>${icon('trash')}Excluir</button><button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Salvar</button>`,
    aoMontar: (d, fechar) => $('[data-excluir]', d).addEventListener('click', async () => {
      fechar();
      if (await confirmar(`"${t.titulo}" sai do edital. Os estudos registrados continuam no histórico.`, { titulo: 'Excluir tópico?', ok: 'Excluir', perigo: true })) S.excluir('topicos', t.id);
    }),
    aoEnviar: f => {
      if (!f.titulo.value.trim()) return false;
      S.salvar('topicos', { ...t, codigo: f.codigo.value.trim() || t.codigo, titulo: f.titulo.value.trim(), detalhe: f.detalhe.value.trim() });
    },
  });
}

/* ---------- Importar (colar texto do edital) ---------- */
// Reconhece itens numerados ("1. …", "1.2 …", "3) …"), mesmo num parágrafo corrido; senão, uma linha = um tópico.
export function separarTopicos(texto) {
  const limpo = String(texto || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
  if (!limpo) return [];
  const marcas = [...limpo.matchAll(/(?:^|\s)(\d{1,2}(?:\.\d{1,2})*)[.)]?\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/g)];
  const partes = marcas.length >= 2
    ? marcas.map((m, i) => ({ codigo: m[1], texto: limpo.slice(m.index + m[0].length, marcas[i + 1]?.index ?? limpo.length) }))
    : limpo.split('\n').map(l => l.replace(/^\s*[-•·*]\s*/, '')).filter(l => l.trim()).map((l, i) => ({ codigo: String(i + 1), texto: l }));
  return partes.map(({ codigo, texto }) => {
    const t = texto.replace(/\s+/g, ' ').trim().replace(/[;.]\s*$/, '');
    const k = t.indexOf('. ');
    return k > 0 && k < 140 ? { codigo, titulo: t.slice(0, k), detalhe: t.slice(k + 2) } : { codigo, titulo: t, detalhe: '' };
  }).filter(x => x.titulo);
}

function abrirImportar() {
  abrirModal({
    titulo: 'Importar tópicos',
    largo: true,
    corpo: html`<div class="form">
      <p class="muted-p">Cole o conteúdo de uma disciplina (do edital em PDF ou do site da banca). Itens numerados viram tópicos; sem numeração, cada linha vira um tópico.</p>
      <label class="field"><span>Disciplina</span><select name="disciplinaId" required>${opcoesDisciplinas('', { vazio: 'Escolha…' })}</select></label>
      <label class="field"><span>Texto</span><textarea name="texto" rows="9" placeholder="1. Constituição: conceito, classificações… 2. Poder constituinte…"></textarea></label>
      <div data-previa class="muted" style="font-size:13.5px"></div>
      <label class="checkline"><input type="checkbox" name="substituir"><span>Substituir os tópicos atuais desta disciplina<small>Desmarcado: os novos entram no fim da lista.</small></span></label>
    </div>`,
    rodape: html`<button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">Importar</button>`,
    aoMontar: d => {
      const f = $('form', d);
      f.addEventListener('input', () => {
        const ts = separarTopicos(f.texto.value);
        $('[data-previa]', d).innerHTML = ts.length ? html`<b>${ts.length}</b> tópicos: ${ts.slice(0, 3).map(t => `${t.codigo}. ${t.titulo}`).join(' · ')}${ts.length > 3 ? '…' : ''}` : '';
      });
    },
    aoEnviar: f => {
      const disc = f.disciplinaId.value;
      const ts = separarTopicos(f.texto.value);
      if (!disc || !ts.length) { toast('Escolha a disciplina e cole o texto.', { erro: true }); return false; }
      const atuais = topicosDe(disc);
      const pares = f.substituir.checked ? atuais.map(t => ['topicos', { id: t.id, excluido: true }]) : [];
      const base = f.substituir.checked ? 0 : Math.max(0, ...atuais.map(t => t.ordem || 0));
      ts.forEach((t, i) => pares.push(['topicos', { disciplinaId: disc, codigo: t.codigo, titulo: t.titulo, detalhe: t.detalhe, grupo: null, ordem: base + i + 1, teoria: false }]));
      S.salvarVarios(pares);
      ui.abertos.add(disc);
      toast(`${ts.length} tópicos importados.`);
    },
  });
}
