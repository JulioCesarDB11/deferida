// Utilidades: HTML seguro, datas locais (AAAA-MM-DD), formatos.

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

/* ---------- HTML com escape automático ---------- */
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);

class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Raw(String(s));
const val = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(val).join('') : v == null || v === false ? '' : esc(v);
// html`<p>${texto}</p>` escapa o texto; html aninhado e raw() passam direto.
export const html = (strings, ...vals) => raw(strings.reduce((acc, s, i) => acc + s + (i < vals.length ? val(vals[i]) : ''), ''));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Datas (sempre no fuso local) ---------- */
const pad = n => String(n).padStart(2, '0');
export const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const hoje = () => toISO(new Date());
export const addDias = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const diffDias = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5); // b - a
export const inicioSemana = iso => addDias(iso, -((parseISO(iso).getDay() + 6) % 7)); // segunda-feira
export const diaDaSemana = iso => (parseISO(iso).getDay() + 6) % 7; // 0 = segunda

export const DIAS_CURTOS = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];
export const fmtData = (iso, o = { day: '2-digit', month: '2-digit' }) => parseISO(iso).toLocaleDateString('pt-BR', o);
export const fmtDataLonga = iso => parseISO(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtMes = iso => parseISO(iso).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');

export function rotuloDia(iso) {
  const d = diffDias(hoje(), iso);
  if (d === 0) return 'hoje';
  if (d === -1) return 'ontem';
  if (d === 1) return 'amanhã';
  return fmtData(iso, { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '');
}

export function rotuloSemana(seg) {
  const dom = addDias(seg, 6);
  const a = parseISO(seg), b = parseISO(dom);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} de ${fmtMes(dom)}`
    : `${a.getDate()} de ${fmtMes(seg)} – ${b.getDate()} de ${fmtMes(dom)}`;
}

/* ---------- Duração ---------- */
export function fmtMin(min) {
  min = Math.round(min || 0);
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m}min`;
  return m ? `${h}h${pad(m)}` : `${h}h`;
}

// Aceita "1h30", "1:30", "90", "45min", "2h"
export function parseDuracao(txt) {
  const s = String(txt || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!s) return 0;
  let m;
  if ((m = s.match(/^(\d+)[:h](\d{1,2})?(?:min)?$/))) return +m[1] * 60 + +(m[2] || 0);
  if ((m = s.match(/^(\d+)(?:m|min)?$/))) return +m[1];
  return NaN;
}

export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const fmtNum = (n, casas = 1) => Number(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const soma = (arr, fn = x => x) => arr.reduce((t, x) => t + (fn(x) || 0), 0);
export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// Normaliza para busca sem acento
export const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
