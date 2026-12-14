// Gráficos em SVG puro.
import { html, raw, fmtNum } from './util.js';

let seq = 0;

// pontos: [{ rotulo, valor }], valores em %
export function grafLinha(pontos, { meta = null, rotuloMeta = '', min = null, max = 100 } = {}) {
  const W = 560, H = 220, L = 34, R = 18, T = 26, B = 30;
  const vals = pontos.map(p => p.valor);
  const lo = min ?? Math.max(0, Math.floor((Math.min(...vals, meta ?? 100) - 10) / 20) * 20);
  const x = i => (pontos.length === 1 ? (L + W - R) / 2 : L + (i * (W - L - R)) / (pontos.length - 1));
  const y = v => T + (1 - (v - lo) / (max - lo)) * (H - T - B);
  const id = 'g' + ++seq;
  let s = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="st1"/><stop offset="1" class="st2"/></linearGradient></defs>`;
  for (let v = lo; v <= max; v += max - lo > 50 ? 20 : 10) {
    s += `<line class="ch-grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="ch-ax" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  }
  if (meta != null) s += `<line class="ch-goal" x1="${L}" x2="${W - R}" y1="${y(meta)}" y2="${y(meta)}"/><text class="ch-goal-t" x="${L + 6}" y="${y(meta) - 7}">${rotuloMeta}</text>`;
  const pts = pontos.map((p, i) => [x(i), y(p.valor)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  if (pts.length > 1) s += `<path class="ch-area" fill="url(#${id})" d="${d} L${pts.at(-1)[0]} ${H - B} L${pts[0][0]} ${H - B} Z"/><path class="ch-line" d="${d}"/>`;
  const passo = Math.ceil(pontos.length / 8);
  pts.forEach((p, i) => {
    const ult = i === pts.length - 1;
    s += `<circle class="ch-dot${ult ? ' last' : ''}" cx="${p[0]}" cy="${p[1]}" r="${ult ? 6 : 4}"><title>${pontos[i].rotulo}: ${fmtNum(pontos[i].valor, 0)}%</title></circle>`;
    if (i % passo === 0 || ult) s += `<text class="ch-ax" x="${p[0]}" y="${H - 8}" text-anchor="middle">${pontos[i].rotulo}</text>`;
    if (ult) s += `<text class="ch-val" x="${p[0]}" y="${p[1] - 14}" text-anchor="${pts.length > 1 ? 'end' : 'middle'}">${fmtNum(pontos[i].valor, 0)}%</text>`;
  });
  return raw(`<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolução em porcentagem de acertos">${s}</svg>`);
}

// segmentos: [{ total, feito, cor, destaque }]
export function donut(segmentos, { centro = '', legenda = '' } = {}) {
  const r = 52, C = 2 * Math.PI * r, gap = segmentos.length > 1 ? 3 : 0;
  const total = segmentos.reduce((t, s) => t + s.total, 0) || 1;
  let s = '', ini = 0;
  for (const seg of segmentos) {
    const len = (seg.total / total) * C, done = (seg.feito / total) * C;
    s += `<circle class="d-track" cx="70" cy="70" r="${r}" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-ini}" transform="rotate(-90 70 70)"/>`;
    if (done > 0) s += `<circle class="d-done${seg.destaque ? ' destaque' : ''}" cx="70" cy="70" r="${r}" stroke="${seg.cor}" stroke-dasharray="${Math.max(0.01, Math.min(done, len - gap))} ${C}" stroke-dashoffset="${-ini}" transform="rotate(-90 70 70)"/>`;
    ini += len;
  }
  return html`<svg class="donut" viewBox="0 0 140 140" role="img" aria-label="${centro} ${legenda}">${raw(s)}
    <text class="d-pct" x="70" y="75" text-anchor="middle">${centro}</text>
    <text class="d-lbl" x="70" y="93" text-anchor="middle">${legenda}</text></svg>`;
}

// dias: [{ data, nivel (0–4), titulo }] em ordem, começando numa segunda-feira
export function heatmap(dias) {
  return html`<div class="heat">${dias.map(d => html`<i data-l="${d.nivel}" class="${d.hoje ? 'today' : ''}" title="${d.titulo}"></i>`)}</div>
    <div class="heat-legend">menos <i></i><i data-l="1"></i><i data-l="2"></i><i data-l="3"></i><i data-l="4"></i> mais</div>`;
}

export function barra(valor, { cor = null, max = 100 } = {}) {
  const w = Math.max(0, Math.min(100, (valor / max) * 100));
  return html`<div class="bar"><i style="width:${w}%;${cor ? `background:${cor}` : ''}"></i></div>`;
}
