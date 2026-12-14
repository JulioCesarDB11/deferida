// Início: contagem regressiva, números da semana, revisões de hoje, ciclo, simulados e constância.
import { html, hoje, addDias, inicioSemana, fmtData, fmtDataLonga, fmtMin, pct } from '../util.js';
import { icon, vazio } from '../ui.js';
import { prefs, prova, proximaEtapa, resumoSemana, sequencia, recordeSequencia, simulados, resultadoObjetiva, revisoesPendentes, acertoPorDisciplina, minutosPorDia, minutosHoje, progressoCiclo, corDisc, nomeDisc } from '../dominio.js';
import { grafLinha, heatmap, barra } from '../charts.js';
import { cartaoCiclo, ligarCiclo } from './ciclo.js';
import { itemRevisao, ligarRevisoes } from './revisoes.js';

function saudacao() {
  const h = new Date().getHours();
  return h < 5 ? 'Boa madrugada' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}

function contagem(e) {
  if (!e) return html`<p class="muted">Sem etapas futuras cadastradas. <a class="link" href="#/ajustes">Cadastrar</a></p>`;
  if (e.dias === 0) {
    return html`<div class="countdown"><span class="n">É hoje</span></div>
      <p class="quando">${e.nome} às ${e.hora}. Documento com foto, caneta preta transparente e chegue cedo: os portões fecham antes do início. Você estudou para isso. ✦</p>`;
  }
  const horas = Math.floor(e.ms / 36e5);
  return html`<div class="countdown"><span class="n">${e.dias}</span><span class="u">${e.dias === 1 ? 'dia' : 'dias'}</span></div>
    <p class="quando">${fmtDataLonga(e.data)}, às ${e.hora}${e.dias <= 7 && horas > 0 ? html` · <b>${horas} horas</b> até lá` : ''}</p>`;
}

export function render() {
  const pr = prefs(), p = prova();
  const e = proximaEtapa();
  const sem = resumoSemana();
  const meta = (pr.metaHorasSemana || 30) * 60;
  const metaDia = meta / 7;
  const hojeMin = minutosHoje();
  const seq = sequencia(), rec = Math.max(recordeSequencia(), seq);
  const todosObj = simulados().filter(s => s.tipo !== 'escrita').map(s => ({ s, r: resultadoObjetiva(s) })).filter(x => x.r.questoes);
  const obj = todosObj.some(x => x.r.completo) ? todosObj.filter(x => x.r.completo) : todosObj;
  const ult = obj.at(-1), ant = obj.at(-2);
  const revs = revisoesPendentes();
  const acertos = acertoPorDisciplina(30);
  const ciclo = progressoCiclo();
  const excelencia = hojeMin >= metaDia;

  // constância: 16 semanas terminando hoje
  const mpd = minutosPorDia();
  const ini = addDias(inicioSemana(hoje()), -15 * 7);
  const dias = [];
  for (let d = ini; d <= hoje(); d = addDias(d, 1)) {
    const m = mpd.get(d) || 0;
    dias.push({ data: d, hoje: d === hoje(), nivel: !m ? 0 : m < 60 ? 1 : m < 150 ? 2 : m < 300 ? 3 : 4, titulo: `${fmtData(d)}: ${m ? fmtMin(m) : 'sem estudo'}` });
  }
  const estudados = dias.filter(d => d.nivel).length;

  const sub = e
    ? e.dias === 0 ? html`Hoje é a <b>${e.nome.toLowerCase()}</b>. Respira: você está pronta.`
      : html`Faltam <b>${e.dias} ${e.dias === 1 ? 'dia' : 'dias'}</b> para a ${e.nome.toLowerCase()} do ${p.sigla}.${ciclo?.item ? html` Hoje o ciclo pede <b>${nomeDisc(ciclo.item.disciplinaId)}</b>.` : ''}`
    : '';

  return html`
    <header class="page-head">
      <div>
        <small>${fmtDataLonga(hoje())}</small>
        <h1>${excelencia ? html`Meta do dia batida, <em>Excelência</em>.` : html`${saudacao()}, <em>${pr.nome}</em>.`}</h1>
        <p class="sub">${sub}</p>
      </div>
      <div class="acoes"><button type="button" class="btn primary lg" data-acao="registrar">${icon('plus')}Registrar</button></div>
    </header>

    <section class="grid g-4">
      <article class="card countdown-card">
        <div class="etapa">${e ? e.nome : 'Prova'}</div>
        ${contagem(e)}
      </article>
      <article class="card stat">
        <div class="label"><span class="ico">${icon('clock')}</span>Horas na semana</div>
        <div class="value">${fmtMin(sem.minutos)}<small> / ${pr.metaHorasSemana}h</small></div>
        <div class="progress"><i style="width:${Math.min(100, pct(sem.minutos, meta))}%"></i></div>
        <div class="foot" style="margin-top:8px">hoje: <b>${fmtMin(hojeMin)}</b> de ${fmtMin(metaDia)}</div>
      </article>
      <article class="card stat destaque">
        <div class="label"><span class="ico">${icon('flame')}</span>Sequência</div>
        <div class="value">${seq}<small> ${seq === 1 ? 'dia' : 'dias'}</small></div>
        <div class="foot">${!seq ? 'estude hoje para começar' : seq >= rec ? html`<b class="accent">seu recorde!</b>` : `recorde: ${rec} ${rec === 1 ? 'dia' : 'dias'}`}</div>
      </article>
      <article class="card stat">
        <div class="label"><span class="ico">${icon('target')}</span>Último simulado</div>
        ${ult ? html`<div class="value">${ult.r.acertos}<small> / ${ult.r.questoes}</small></div>
          <div class="foot">${ult.r.habilitada ? html`<b class="up">passaria no corte</b>` : html`<b class="down">abaixo do mínimo</b>`}${ant ? html` · ${ult.r.pct >= ant.r.pct ? '▲' : '▼'} ${Math.abs(ult.r.pct - ant.r.pct)} p.p.` : ''}</div>`
        : html`<div class="value">—</div><div class="foot"><a class="link" href="#/simulados">Lançar o primeiro</a></div>`}
      </article>
    </section>

    <section class="grid g-21">
      <article class="card">
        <div class="card-title"><h2>Revisões de hoje</h2><a class="link" href="#/revisoes">ver todas</a></div>
        ${revs.length ? html`<div class="lista">${revs.slice(0, 6).map(r => itemRevisao(r, { compacto: true }))}</div>
          ${revs.length > 6 ? html`<p style="margin-top:10px"><a class="link" href="#/revisoes">+ ${revs.length - 6} revisões</a></p>` : ''}`
        : vazio('Tudo revisado', 'Nenhuma revisão para hoje. Os estudos que você registrar ganham revisões em 1, 7 e 30 dias.')}
      </article>
      <article class="card">
        <div class="card-title"><h2>Ciclo de estudos</h2><a class="link" href="#/ciclo">abrir</a></div>
        ${cartaoCiclo()}
      </article>
    </section>

    <section class="grid g-21">
      <article class="card">
        <div class="card-title"><h2>Evolução nos simulados</h2><span class="hint">% de acertos · mínimo ${p.minimoTotal}%</span></div>
        ${obj.length ? grafLinha(obj.slice(-12).map(x => ({ rotulo: fmtData(x.s.data), valor: x.r.pct })), { meta: p.minimoTotal, rotuloMeta: `mínimo ${p.minimoTotal}%` })
        : vazio('Sem simulados ainda', 'Lance os simulados para acompanhar a evolução contra o corte do edital.', html`<a class="btn soft" href="#/simulados">Ir para simulados</a>`)}
      </article>
      <article class="card">
        <div class="card-title"><h2>Acerto por disciplina</h2><span class="hint">questões · 30 dias</span></div>
        ${acertos.length ? html`<div class="bars">${acertos.slice(0, 8).map(a => html`
          <div class="bar-row"><span class="nome"><i class="dot" style="background:${corDisc(a.disciplinaId)}"></i>${nomeDisc(a.disciplinaId)}</span>${barra(a.pct, { cor: a.pct < 60 ? 'var(--bad)' : null })}<b>${a.pct}%</b></div>`)}</div>
          ${acertos.some(a => a.pct < 60) ? html`<p class="muted" style="font-size:12.5px;margin-top:12px"><span class="flag">reforçar</span> abaixo de 60%: priorize questões dessas disciplinas.</p>` : ''}`
        : vazio('Sem questões registradas', 'Ao registrar estudos com questões, o acerto por disciplina aparece aqui.')}
      </article>
    </section>

    <section class="grid g-12">
      <article class="card">
        <div class="card-title"><h2>Semana</h2><span class="hint">${fmtMin(sem.minutos)} · ${sem.questoes} questões${sem.questoes ? ` · ${pct(sem.acertos, sem.questoes)}%` : ''}</span></div>
        ${barrasSemana(mpd, metaDia)}
      </article>
      <article class="card">
        <div class="card-title"><h2>Constância</h2><span class="hint">${estudados} dias estudados em 16 semanas</span></div>
        ${heatmap(dias)}
      </article>
    </section>`;
}

function barrasSemana(mpd, metaDia) {
  const seg = inicioSemana(hoje());
  const dias = Array.from({ length: 7 }, (_, i) => addDias(seg, i));
  const max = Math.max(metaDia, ...dias.map(d => mpd.get(d) || 0));
  const nomes = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
  return html`<div class="semana-barras">${dias.map((d, i) => {
    const m = mpd.get(d) || 0;
    return html`<div class="sb ${d === hoje() ? 'hoje' : ''} ${d > hoje() ? 'futuro' : ''}" title="${fmtMin(m)}">
      <span class="v">${m ? fmtMin(m) : ''}</span>
      <div class="col-b"><i style="height:${Math.round((m / max) * 100)}%"></i><b class="meta-l" style="bottom:${Math.round((metaDia / max) * 100)}%"></b></div>
      <span class="d">${nomes[i]}</span></div>`;
  })}</div>`;
}

export function montar(page) {
  ligarRevisoes(page);
  ligarCiclo(page);
}
