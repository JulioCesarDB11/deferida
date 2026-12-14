// Aparência deste aparelho: cor de destaque (rosa/azul) e modo (claro/escuro).
// O index.html aplica o valor salvo antes do CSS carregar, para não piscar o tema errado.
const K = 'deferida:aparencia';
const PADRAO = { cor: 'rosa', modo: 'claro' };
const COR_BARRA = { claro: '#ffffff', escuro: '#0C0C0F' };

export function aparencia() {
  try { return { ...PADRAO, ...JSON.parse(localStorage.getItem(K)) }; } catch { return { ...PADRAO }; }
}

function aplicar(a) {
  const h = document.documentElement;
  h.dataset.cor = a.cor;
  h.dataset.tema = a.modo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_BARRA[a.modo]);
}

export function definir(mudanca) {
  const a = { ...aparencia(), ...mudanca };
  try { localStorage.setItem(K, JSON.stringify(a)); } catch {}
  aplicar(a);
  document.dispatchEvent(new CustomEvent('aparencia', { detail: a }));
}

export const alternarModo = () => definir({ modo: aparencia().modo === 'escuro' ? 'claro' : 'escuro' });

aplicar(aparencia());
