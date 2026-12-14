// Simulados: objetiva (acertos por bloco/disciplina, corte do edital) e escritas (notas 0–10).
import * as S from '../store.js';
import { html, $, $$, hoje, fmtData, fmtNum, pct, soma } from '../util.js';
import { icon, abrirModal, confirmar, toast, vazio, confete } from '../ui.js';
import { prova, simulados, resultadoObjetiva, resultadoEscrita, disciplinasPorBloco } from '../dominio.js';
import { grafLinha, barra } from '../charts.js';

const nota = n => fmtNum(n, 1);

function painelResultado(r) {
  if (!r.questoes) return html`<div class="resultado-ao-vivo"><span class="muted">Preencha questões e acertos para ver o resultado com o corte do edital.</span></div>`;
  return html`<div class="resultado-ao-vivo ${r.habilitada ? 'ok' : 'fail'}">
    <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
      <div><div class="big">${nota(r.nota)} <small class="muted" style="font-family:var(--sans);font-size:14px">de 10</small></div>
      <div class="muted" style="font-size:13px">${r.acertos} de ${r.questoes} acertos · ${r.pct}%</div></div>
      ${r.habilitada ? html`<span class="badge ok">${icon('check')}Passaria no corte</span>` : html`<span class="badge fail">Abaixo do mínimo</span>`}
    </div>
    ${blocosBadges(r)}
    ${r.motivo && !r.habilitada ? html`<div style="font-size:13px;font-weight:600;color:var(--bad)">${r.motivo}</div>` : ''}
    ${!r.completo ? html`<div class="muted" style="font-size:12px">Simulado parcial: mínimos proporcionais (total ≥ ${r.minimoTotal}).</div>` : ''}
  </div>`;
}

const blocosBadges = r => html`<div class="blocos">${r.blocos.filter(b => b.questoesSim).map(b => html`
  <span class="badge ${b.ok ? 'ok' : 'fail'}" title="Mínimo ${b.minimoSim}">${b.nome.replace('Bloco ', 'B')} ${b.acertos}/${b.questoesSim}${b.ok ? '' : ` (mín. ${b.minimoSim})`}</span>`)}</div>`;

export function abrirFormSimulado(base = {}) {
  const ed = base.id ? S.obter('simulados', base.id) : null;
  const s = { tipo: 'objetiva', nome: '', data: hoje(), origem: '', modo: 'bloco', linhas: [], notaCorte: '', notas: {}, anotacoes: '', ...ed, ...base };
  const p = prova();
  const blocos = disciplinasPorBloco().filter(b => p.blocos.some(x => x.id === b.id));
  const linha = (blocoId, discId) => s.linhas.find(l => l.blocoId === blocoId && (l.disciplinaId || null) === (discId || null));
  const v = x => (x == null ? '' : x);
  const n = (s.notas || {});

  abrirModal({
    titulo: ed ? 'Editar simulado' : 'Lançar simulado',
    largo: true,
    corpo: html`<div class="form">
      <div class="seg" role="radiogroup" aria-label="Tipo de prova">
        <label><input type="radio" name="tipo" value="objetiva" ${s.tipo === 'objetiva' ? 'checked' : ''}><span>Objetiva</span></label>
        <label><input type="radio" name="tipo" value="escrita" ${s.tipo === 'escrita' ? 'checked' : ''}><span>Escrita (discursiva e sentenças)</span></label>
      </div>
      <div class="row">
        <label class="field"><span>Nome</span><input name="nome" value="${s.nome}" placeholder="ex.: Simulado 4 · Reta final" required></label>
        <label class="field"><span>Data</span><input type="date" name="data" value="${s.data}" required></label>
      </div>
      <label class="field"><span>Origem <small>(curso, banca, prova anterior)</small></span><input name="origem" value="${s.origem || ''}" placeholder="ex.: TRF5 2024 · FGV"></label>

      <div data-obj ${s.tipo === 'objetiva' ? '' : 'hidden'} class="form">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <span class="field-label">Acertos</span>
          <div class="seg" role="radiogroup" aria-label="Lançar por">
            <label><input type="radio" name="modo" value="bloco" ${s.modo !== 'disciplina' ? 'checked' : ''}><span>Por bloco</span></label>
            <label><input type="radio" name="modo" value="disciplina" ${s.modo === 'disciplina' ? 'checked' : ''}><span>Por disciplina</span></label>
          </div>
        </div>
        <table class="tabela-sim" data-modo="bloco" ${s.modo === 'disciplina' ? 'hidden' : ''}>
          <thead><tr><th>Bloco</th><th>Questões</th><th>Acertos</th></tr></thead>
          <tbody>${p.blocos.map(b => { const l = ed && s.modo !== 'disciplina' ? linha(b.id, null) : null; return html`
            <tr><td><b>${b.nome}</b> <span class="muted" style="font-size:12.5px">mín. ${b.minimo} de ${b.questoes}</span></td>
            <td><input type="number" min="0" inputmode="numeric" data-q="${b.id}" value="${l ? l.questoes : ed ? '' : b.questoes}" aria-label="Questões do ${b.nome}"></td>
            <td><input type="number" min="0" inputmode="numeric" data-a="${b.id}" value="${v(l?.acertos)}" aria-label="Acertos do ${b.nome}"></td></tr>`; })}</tbody>
        </table>
        <table class="tabela-sim" data-modo="disciplina" ${s.modo === 'disciplina' ? '' : 'hidden'}>
          <thead><tr><th>Disciplina</th><th>Questões</th><th>Acertos</th></tr></thead>
          <tbody>${blocos.map(b => html`
            <tr class="bloco"><td colspan="3">${b.nome}</td></tr>
            ${b.disciplinas.map(d => { const l = s.modo === 'disciplina' ? linha(b.id, d.id) : null; return html`
              <tr><td><i class="dot" style="background:${d.cor}"></i> ${d.nome}</td>
              <td><input type="number" min="0" inputmode="numeric" data-qd="${d.id}" data-bloco="${b.id}" value="${v(l?.questoes)}" aria-label="Questões de ${d.nome}"></td>
              <td><input type="number" min="0" inputmode="numeric" data-ad="${d.id}" value="${v(l?.acertos)}" aria-label="Acertos de ${d.nome}"></td></tr>`; })}`)}</tbody>
        </table>
        <div data-resultado></div>
        <label class="field"><span>Nota de corte estimada <small>(em acertos, opcional; ex.: o 300º colocado)</small></span><input type="number" name="notaCorte" min="0" max="100" inputmode="numeric" value="${v(s.notaCorte)}"></label>
      </div>

      <div data-esc ${s.tipo === 'escrita' ? '' : 'hidden'} class="form">
        <div class="row-3">${p.escritas.map(e => html`
          <label class="field"><span>${e.nome}</span><input type="number" min="0" max="10" step="0.01" inputmode="decimal" data-nota="${e.id}" value="${v(n[e.id])}" placeholder="0 a 10"><small>mínimo ${e.minimo}</small></label>`)}</div>
      </div>

      <label class="field"><span>Anotações <small>(onde errou, o que revisar)</small></span><textarea name="anotacoes" rows="2">${s.anotacoes || ''}</textarea></label>
      <p class="erro-msg" data-erro hidden></p>
    </div>`,
    rodape: html`${ed ? html`<button type="button" class="btn ghost esq" data-excluir>${icon('trash')}Excluir</button>` : ''}
      <button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">${ed ? 'Salvar' : 'Lançar'}</button>`,
    aoMontar: (d, fechar) => {
      const f = $('form', d);
      const atualizar = () => {
        $('[data-obj]', d).hidden = f.tipo.value !== 'objetiva';
        $('[data-esc]', d).hidden = f.tipo.value !== 'escrita';
        $('[data-modo="bloco"]', d).hidden = f.modo.value !== 'bloco';
        $('[data-modo="disciplina"]', d).hidden = f.modo.value !== 'disciplina';
        // só entram na prévia as linhas com acertos preenchidos
        $('[data-resultado]', d).innerHTML = painelResultado(resultadoObjetiva({ linhas: coletarLinhas(d, f.modo.value).filter(l => !l.vazio) }));
      };
      f.addEventListener('input', atualizar);
      f.addEventListener('change', atualizar);
      atualizar();
      $('[data-excluir]', d)?.addEventListener('click', async () => {
        fechar();
        if (await confirmar(`"${ed.nome}" será apagado.`, { titulo: 'Excluir simulado?', ok: 'Excluir', perigo: true })) {
          S.excluir('simulados', ed.id);
          toast('Simulado excluído.');
        }
      });
    },
    aoEnviar: f => {
      const erro = msg => { const el = $('[data-erro]', f); el.textContent = msg; el.hidden = false; return false; };
      $$('.invalido', f).forEach(x => x.classList.remove('invalido'));
      if (!f.nome.value.trim()) { f.nome.classList.add('invalido'); return erro('Dê um nome ao simulado.'); }
      if (!f.data.value) return erro('Informe a data.');
      const dados = { ...(ed || {}), tipo: f.tipo.value, nome: f.nome.value.trim(), data: f.data.value, origem: f.origem.value.trim(), anotacoes: f.anotacoes.value.trim() };
      if (dados.tipo === 'objetiva') {
        const linhas = coletarLinhas(f, f.modo.value);
        const ruim = linhas.find(l => l.acertos > l.questoes);
        if (ruim) { ruim.el.classList.add('invalido'); return erro('Há acertos maiores que o número de questões.'); }
        const semAcerto = linhas.find(l => l.questoes && l.vazio);
        if (semAcerto) { semAcerto.el.classList.add('invalido'); return erro('Preencha os acertos em branco (ou zere as questões dessa linha).'); }
        if (!linhas.some(l => l.questoes)) return erro('Lance as questões e os acertos de pelo menos um bloco.');
        Object.assign(dados, { modo: f.modo.value, linhas: linhas.filter(l => l.questoes).map(({ el, vazio, ...l }) => l), notaCorte: f.notaCorte.value === '' ? null : +f.notaCorte.value, notas: {} });
      } else {
        const notas = {};
        for (const inp of $$('[data-nota]', f)) {
          if (inp.value === '') continue;
          const x = +inp.value;
          if (x < 0 || x > 10) { inp.classList.add('invalido'); return erro('As notas vão de 0 a 10.'); }
          notas[inp.dataset.nota] = x;
        }
        if (!Object.keys(notas).length) return erro('Lance pelo menos uma nota.');
        Object.assign(dados, { notas, linhas: [], modo: null, notaCorte: null });
      }
      const salvo = S.salvar('simulados', dados);
      const r = salvo.tipo === 'objetiva' ? resultadoObjetiva(salvo) : resultadoEscrita(salvo);
      if (!ed && r.habilitada) confete();
      toast(ed ? 'Simulado atualizado.' : r.habilitada ? 'Lançado. Passaria no corte!' : 'Simulado lançado.');
    },
  });
}

function coletarLinhas(root, modo) {
  const num = el => (el.value === '' ? 0 : +el.value);
  if (modo === 'bloco') {
    return $$('[data-q]', root).map(q => {
      const a = $(`[data-a="${q.dataset.q}"]`, root);
      return { blocoId: q.dataset.q, disciplinaId: null, questoes: num(q), acertos: num(a), vazio: a.value === '', el: a };
    });
  }
  return $$('[data-qd]', root).map(q => {
    const a = $(`[data-ad="${q.dataset.qd}"]`, root);
    return { blocoId: q.dataset.bloco, disciplinaId: q.dataset.qd, questoes: num(q), acertos: num(a), vazio: a.value === '', el: a };
  });
}

/* ---------- Tela ---------- */
export function render() {
  const p = prova();
  const todos = simulados();
  const todosObj = todos.filter(s => s.tipo !== 'escrita').map(s => ({ s, r: resultadoObjetiva(s) })).filter(x => x.r.questoes);
  // Estatísticas comparam só provas completas (100 questões); baterias parciais ficam na lista
  const soCompletos = todosObj.some(x => x.r.completo);
  const obj = soCompletos ? todosObj.filter(x => x.r.completo) : todosObj;
  const esc = todos.filter(s => s.tipo === 'escrita').map(s => ({ s, r: resultadoEscrita(s) }));
  const ult = obj.at(-1), ant = obj.at(-2);
  const melhor = obj.reduce((m, x) => (!m || x.r.pct > m.r.pct ? x : m), null);
  const ult3 = obj.slice(-3);
  const media3 = ult3.length ? Math.round(soma(ult3, x => x.r.pct) / ult3.length) : null;
  const habil = obj.filter(x => x.r.habilitada).length;
  const ult5 = obj.slice(-5);
  const porBloco = p.blocos.map(b => {
    const q = soma(ult5, x => x.r.blocos.find(y => y.id === b.id).questoesSim);
    const a = soma(ult5, x => x.r.blocos.find(y => y.id === b.id).acertos);
    return { b, q, pct: pct(a, q), minPct: Math.round((b.minimo / b.questoes) * 100) };
  });
  const lista = [...todos].reverse();

  return html`
    <header class="page-head">
      <div><small>${p.sigla} · ${p.banca} · 100 questões, 1 alternativa certa</small><h1>Simulados</h1>
      <p class="sub">Corte do edital: <b>${p.blocos.map(b => b.minimo).join(' · ')}</b> acertos nos blocos e <b>${p.minimoTotal}</b> no total. Seguem para as escritas as <b>${p.classificados}</b> maiores notas.</p></div>
      <div class="acoes"><button type="button" class="btn primary" data-novo>${icon('plus')}Lançar simulado</button></div>
    </header>
    ${!todos.length ? html`<article class="card">${vazio('Nenhum simulado ainda', 'Lance cada simulado com os acertos por bloco. O app confere os mínimos do edital e acompanha sua evolução.', html`<button type="button" class="btn primary" data-novo>${icon('plus')}Lançar simulado</button>`)}</article>` : html`
    <section class="grid g-4">
      <article class="card stat destaque"><div class="label"><span class="ico">${icon('target')}</span>Último</div>
        <div class="value">${ult ? ult.r.acertos : '—'}<small>${ult ? ` / ${ult.r.questoes}` : ''}</small></div>
        <div class="foot">${ult && ant ? html`<b class="${ult.r.pct >= ant.r.pct ? 'up' : 'down'}">${ult.r.pct >= ant.r.pct ? '▲' : '▼'} ${Math.abs(ult.r.pct - ant.r.pct)} p.p.</b> vs. anterior` : ult ? `${ult.r.pct}% de acertos` : 'sem objetivas'}</div></article>
      <article class="card stat"><div class="label"><span class="ico">${icon('trend')}</span>Melhor</div><div class="value">${melhor ? melhor.r.pct + '%' : '—'}</div><div class="foot">${melhor ? melhor.s.nome : ''}</div></article>
      <article class="card stat"><div class="label"><span class="ico">${icon('clock')}</span>Média dos últimos 3</div><div class="value">${media3 != null ? media3 + '%' : '—'}</div><div class="foot">mínimo do edital: ${p.minimoTotal}%</div></article>
      <article class="card stat"><div class="label"><span class="ico">${icon('check')}</span>Passaria no corte</div><div class="value">${habil}<small> / ${obj.length}</small></div><div class="foot">${soCompletos ? 'simulados completos' : 'simulados objetivos'}</div></article>
    </section>
    ${obj.length ? html`<section class="grid g-21">
      <article class="card"><div class="card-title"><h2>Evolução</h2><span class="hint">% de acertos${soCompletos ? ' · só simulados completos' : ''}</span></div>
        ${grafLinha(obj.map(x => ({ rotulo: fmtData(x.s.data), valor: x.r.pct })), { meta: p.minimoTotal, rotuloMeta: `mínimo ${p.minimoTotal}%` })}</article>
      <article class="card"><div class="card-title"><h2>Por bloco</h2><span class="hint">últimos ${ult5.length}</span></div>
        <div class="bars">${porBloco.map(x => html`<div class="bar-row"><span class="nome">${x.b.nome}</span>${barra(x.pct)}<b>${x.q ? x.pct + '%' : '—'}</b></div>`)}</div>
        <p class="muted" style="font-size:12.5px;margin-top:14px">Mínimo por bloco: ${porBloco.map(x => `${x.b.nome.replace('Bloco ', 'B')} ${x.minPct}%`).join(' · ')}. O total exige ${p.minimoTotal}%, então mire bem acima dos mínimos.</p></article>
    </section>` : ''}
    <section class="grid g-2">${lista.map(s => s.tipo === 'escrita' ? cardEscrita(s, esc.find(x => x.s === s).r) : cardObjetiva(s, resultadoObjetiva(s)))}</section>`}`;
}

function cardObjetiva(s, r) {
  const corte = s.notaCorte != null && s.notaCorte !== '' ? +s.notaCorte : null;
  return html`<article class="card hover sim-card" data-sim="${s.id}">
    <div class="sim-top">
      <div><div class="sim-nome">${s.nome}</div><div class="muted" style="font-size:13px">${fmtData(s.data, { day: '2-digit', month: 'short', year: 'numeric' })}${s.origem ? ` · ${s.origem}` : ''}</div></div>
      <div class="sim-nota">${nota(r.nota)}<small> /10</small></div>
    </div>
    ${blocosBadges(r)}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;font-size:13px">
      ${r.habilitada ? html`<span class="badge ok">${icon('check')}Passaria no corte</span>` : html`<span class="badge fail">${r.motivo || 'Abaixo do mínimo'}</span>`}
      ${corte != null ? html`<span class="muted">Corte estimado ${corte} · <b class="${r.acertos >= corte ? 'up' : 'down'}">${r.acertos >= corte ? '+' : ''}${r.acertos - corte}</b></span>` : html`<span class="muted">${r.acertos}/${r.questoes} · ${r.pct}%</span>`}
    </div>
  </article>`;
}

function cardEscrita(s, r) {
  return html`<article class="card hover sim-card" data-sim="${s.id}">
    <div class="sim-top">
      <div><div class="sim-nome">${s.nome}</div><div class="muted" style="font-size:13px">Escrita · ${fmtData(s.data, { day: '2-digit', month: 'short', year: 'numeric' })}${s.origem ? ` · ${s.origem}` : ''}</div></div>
      <div class="sim-nota">${r.media != null ? nota(r.media) : '—'}<small> média</small></div>
    </div>
    <div class="blocos">${r.provas.filter(x => x.nota != null).map(x => html`<span class="badge ${x.ok ? 'ok' : 'fail'}">${x.nome} ${nota(x.nota)}</span>`)}</div>
    ${r.habilitada ? html`<span class="badge ok" style="align-self:flex-start">${icon('check')}Todas acima de 6</span>` : html`<span class="badge fail" style="align-self:flex-start">Alguma nota abaixo de 6</span>`}
  </article>`;
}

export function montar(page) {
  page.addEventListener('click', e => {
    if (e.target.closest('[data-novo]')) return abrirFormSimulado();
    const c = e.target.closest('[data-sim]');
    if (c) abrirFormSimulado({ id: c.dataset.sim });
  });
}
