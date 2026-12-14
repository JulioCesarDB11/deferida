// Registro de estudos: formulário (usado em todo o app) e histórico.
import * as S from '../store.js';
import { html, $, $$, hoje, addDias, fmtMin, parseDuracao, pct, soma, rotuloDia } from '../util.js';
import { icon, abrirModal, confirmar, toast, opcoesDisciplinas, opcoesTopicos, vazio } from '../ui.js';
import { estudos, salvarEstudo, excluirEstudo, revisoesDoEstudo, tituloEstudo, disciplinas, prefs, corDisc, nomeDisc } from '../dominio.js';
import { barra } from '../charts.js';

export const TIPOS = { teoria: 'Teoria', questoes: 'Questões', revisao: 'Revisão', lei: 'Lei seca' };

export function abrirFormEstudo(base = {}) {
  const ed = base.id ? S.obter('estudos', base.id) : null;
  const e = { data: hoje(), disciplinaId: '', topicoId: '', assunto: '', tipo: 'teoria', minutos: '', questoes: '', acertos: '', notas: '', ...ed, ...base };
  const temRevisoes = ed && revisoesDoEstudo(ed.id).length > 0;
  const iv = (prefs()?.intervalosRevisao || [1, 7, 30]).join(', ');

  abrirModal({
    titulo: ed ? 'Editar estudo' : 'Registrar estudo',
    corpo: html`<div class="form">
      <div class="row">
        <label class="field"><span>Data</span><input type="date" name="data" value="${e.data}" required max="${addDias(hoje(), 1)}"></label>
        <label class="field"><span>Tempo</span><input name="tempo" inputmode="text" placeholder="ex.: 1h30, 50min" value="${e.minutos ? fmtMin(e.minutos) : ''}"></label>
      </div>
      <div class="chips" aria-label="Atalhos de tempo">${[25, 50, 60, 90, 120].map(m => html`<button type="button" class="chip" data-min="${m}">${fmtMin(m)}</button>`)}</div>
      <label class="field"><span>Disciplina</span><select name="disciplinaId" required>${opcoesDisciplinas(e.disciplinaId, { vazio: 'Escolha…' })}</select></label>
      <label class="field"><span>Tópico do edital</span><select name="topicoId">${opcoesTopicos(e.disciplinaId, e.topicoId)}</select></label>
      <label class="field" data-assunto ${e.topicoId ? 'hidden' : ''}><span>Assunto <small>(opcional)</small></span><input name="assunto" value="${e.assunto || ''}" placeholder="ex.: Súmulas do STF sobre competência"></label>
      <div class="field"><span class="field-label">Tipo</span><div class="chips">${Object.entries(TIPOS).map(([k, v]) => html`
        <label><input type="radio" name="tipo" value="${k}" ${e.tipo === k ? 'checked' : ''}><span>${v}</span></label>`)}</div></div>
      <div class="row">
        <label class="field"><span>Questões feitas</span><input type="number" name="questoes" min="0" inputmode="numeric" value="${e.questoes ?? ''}"></label>
        <label class="field"><span>Acertos <small data-pct></small></span><input type="number" name="acertos" min="0" inputmode="numeric" value="${e.acertos ?? ''}"></label>
      </div>
      <label class="field"><span>Anotações <small>(opcional)</small></span><textarea name="notas" rows="2" placeholder="O que ficou de dúvida, onde errou…">${e.notas || ''}</textarea></label>
      ${temRevisoes ? '' : html`<label class="checkline"><input type="checkbox" name="agendar" ${ed ? '' : e.tipo === 'questoes' ? '' : 'checked'}><span>Agendar revisões<small>Daqui a ${iv} dias</small></span></label>`}
      <label class="checkline" data-teoria ${e.topicoId ? '' : 'hidden'}><input type="checkbox" name="marcarTeoria" ${!ed && ['teoria', 'lei'].includes(e.tipo) ? 'checked' : ''}><span>Marcar a teoria deste tópico como vista no edital</span></label>
      <p class="erro-msg" data-erro hidden></p>
    </div>`,
    rodape: html`${ed ? html`<button type="button" class="btn ghost esq" data-excluir>${icon('trash')}Excluir</button>` : ''}
      <button type="button" class="btn" data-fechar>Cancelar</button><button class="btn primary">${ed ? 'Salvar' : 'Registrar'}</button>`,
    aoMontar: (d, fechar) => {
      const f = $('form', d);
      const atualizarPct = () => {
        const q = +f.questoes.value, a = +f.acertos.value;
        $('[data-pct]', d).textContent = q && f.acertos.value !== '' ? `· ${pct(a, q)}%` : '';
      };
      f.disciplinaId.addEventListener('change', () => {
        f.topicoId.innerHTML = opcoesTopicos(f.disciplinaId.value, '');
        $('[data-assunto]', d).hidden = false;
        $('[data-teoria]', d).hidden = true;
      });
      f.topicoId.addEventListener('change', () => {
        $('[data-assunto]', d).hidden = !!f.topicoId.value;
        $('[data-teoria]', d).hidden = !f.topicoId.value;
      });
      $$('[data-min]', d).forEach(b => b.addEventListener('click', () => { f.tempo.value = fmtMin(+b.dataset.min); }));
      f.questoes.addEventListener('input', atualizarPct);
      f.acertos.addEventListener('input', atualizarPct);
      atualizarPct();
      $('[data-excluir]', d)?.addEventListener('click', async () => {
        fechar();
        if (await confirmar('O registro e as revisões agendadas a partir dele serão apagados.', { titulo: 'Excluir estudo?', ok: 'Excluir', perigo: true })) {
          excluirEstudo(ed.id);
          toast('Estudo excluído.');
        }
      });
    },
    aoEnviar: f => {
      const erro = msg => { const p = $('[data-erro]', f); p.textContent = msg; p.hidden = false; return false; };
      const minutos = parseDuracao(f.tempo.value);
      const questoes = f.questoes.value === '' ? 0 : +f.questoes.value;
      const acertos = f.acertos.value === '' ? 0 : +f.acertos.value;
      if (!f.data.value) return erro('Informe a data.');
      if (!f.disciplinaId.value) return erro('Escolha a disciplina.');
      if (Number.isNaN(minutos)) return erro('Não entendi o tempo. Use algo como 1h30, 90 ou 45min.');
      if (!minutos && !questoes) return erro('Informe o tempo de estudo ou as questões feitas.');
      if (acertos > questoes) return erro('Os acertos não podem passar do número de questões.');
      const novo = salvarEstudo({
        ...(ed || {}),
        data: f.data.value,
        disciplinaId: f.disciplinaId.value,
        topicoId: f.topicoId.value || null,
        assunto: f.topicoId.value ? '' : f.assunto.value.trim(),
        tipo: f.tipo.value,
        minutos, questoes, acertos,
        notas: f.notas.value.trim(),
      }, { agendar: !!f.agendar?.checked, marcarTeoria: !!f.marcarTeoria?.checked && !$('[data-teoria]', f).hidden });
      toast(ed ? 'Estudo atualizado.' : `Registrado: ${fmtMin(novo.minutos)} de ${nomeDisc(novo.disciplinaId)}.`);
    },
  });
}

/* ---------- Tela ---------- */
const filtro = { periodo: '7', disciplinaId: '' };

function lista() {
  const ini = filtro.periodo === 'tudo' ? '0000' : addDias(hoje(), -(+filtro.periodo - 1));
  return estudos()
    .filter(e => e.data >= ini && (!filtro.disciplinaId || e.disciplinaId === filtro.disciplinaId))
    .sort((a, b) => (a.data === b.data ? (b.criadoEm || 0) - (a.criadoEm || 0) : a.data < b.data ? 1 : -1));
}

export function render() {
  const es = lista();
  const min = soma(es, e => e.minutos), q = soma(es, e => e.questoes), a = soma(es, e => e.acertos);
  const porDisc = disciplinas().map(d => ({ d, min: soma(es.filter(e => e.disciplinaId === d.id), e => e.minutos) })).filter(x => x.min > 0).sort((x, y) => y.min - x.min);
  const maxMin = porDisc[0]?.min || 1;
  const dias = new Map();
  for (const e of es) { if (!dias.has(e.data)) dias.set(e.data, []); dias.get(e.data).push(e); }

  return html`
    <header class="page-head">
      <div><small>Histórico</small><h1>Estudos</h1></div>
      <div class="acoes"><button type="button" class="btn primary" data-novo>${icon('plus')}Registrar estudo</button></div>
    </header>
    <div class="filtros">
      <div class="seg" role="group" aria-label="Período">${[['7', '7 dias'], ['30', '30 dias'], ['tudo', 'Tudo']].map(([v, t]) => html`
        <button type="button" class="${filtro.periodo === v ? 'on' : ''}" data-periodo="${v}">${t}</button>`)}</div>
      <select data-disc aria-label="Disciplina">${opcoesDisciplinas(filtro.disciplinaId, { vazio: 'Todas as disciplinas' })}</select>
    </div>
    <section class="grid g-4">
      <article class="card stat"><div class="label"><span class="ico">${icon('clock')}</span>Tempo</div><div class="value">${fmtMin(min)}</div><div class="foot">${es.length} ${es.length === 1 ? 'registro' : 'registros'}</div></article>
      <article class="card stat"><div class="label"><span class="ico">${icon('check')}</span>Questões</div><div class="value">${q}</div><div class="foot">${a} acertos</div></article>
      <article class="card stat destaque"><div class="label"><span class="ico">${icon('target')}</span>Acerto</div><div class="value">${q ? pct(a, q) + '%' : '—'}</div><div class="foot">média do período</div></article>
      <article class="card stat"><div class="label"><span class="ico">${icon('trend')}</span>Por dia</div><div class="value">${fmtMin(dias.size ? min / dias.size : 0)}</div><div class="foot">nos ${dias.size} ${dias.size === 1 ? 'dia estudado' : 'dias estudados'}</div></article>
    </section>
    <section class="grid g-12">
      <article class="card">
        <div class="card-title"><h2>Tempo por disciplina</h2></div>
        ${porDisc.length ? html`<div class="bars">${porDisc.map(x => html`
          <div class="bar-row"><span class="nome"><i class="dot" style="background:${x.d.cor}"></i>${x.d.nome}</span>${barra(x.min, { max: maxMin, cor: x.d.cor })}<b>${fmtMin(x.min)}</b></div>`)}</div>`
          : vazio('Nada por aqui ainda', 'Os registros do período aparecem aqui.')}
      </article>
      <article class="card">
        <div class="card-title"><h2>Registros</h2><span class="hint">toque para editar</span></div>
        ${es.length ? html`<div>${[...dias.entries()].map(([dia, lst]) => html`
          <div class="grupo-dia"><span>${rotuloDia(dia)}</span><span>${fmtMin(soma(lst, e => e.minutos))}</span></div>
          <div class="lista">${lst.map(itemEstudo)}</div>`)}</div>`
          : vazio('Nenhum estudo registrado', 'Registre cada sessão: tempo, questões e o tópico do edital. É isso que alimenta os gráficos, o ciclo e as revisões.', html`<button type="button" class="btn primary" data-novo>${icon('plus')}Registrar estudo</button>`)}
      </article>
    </section>`;
}

export function itemEstudo(e) {
  return html`<div class="item clicavel" data-estudo="${e.id}">
    <span class="dot" style="background:${corDisc(e.disciplinaId)}"></span>
    <div class="corpo">
      <div class="titulo">${tituloEstudo(e)}</div>
      <div class="meta"><span>${nomeDisc(e.disciplinaId)}</span><span>${TIPOS[e.tipo] || ''}</span>${e.minutos ? html`<span>${fmtMin(e.minutos)}</span>` : ''}${e.questoes ? html`<span>${e.acertos}/${e.questoes} · ${pct(e.acertos, e.questoes)}%</span>` : ''}</div>
    </div>
  </div>`;
}

export function montar(page) {
  page.addEventListener('click', e => {
    if (e.target.closest('[data-novo]')) return abrirFormEstudo(filtro.disciplinaId ? { disciplinaId: filtro.disciplinaId } : {});
    const p = e.target.closest('[data-periodo]');
    if (p) { filtro.periodo = p.dataset.periodo; return redesenhar(page); }
    const it = e.target.closest('[data-estudo]');
    if (it) abrirFormEstudo({ id: it.dataset.estudo });
  });
  $('[data-disc]', page).addEventListener('change', ev => { filtro.disciplinaId = ev.target.value; redesenhar(page); });
}

function redesenhar(page) {
  page.innerHTML = render();
  // os ouvintes ficam no próprio "page"; só o select precisa ser religado
  $('[data-disc]', page).addEventListener('change', ev => { filtro.disciplinaId = ev.target.value; redesenhar(page); });
}
