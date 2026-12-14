// Armazenamento local (IndexedDB). Cada coleção guarda registros { id, ... , atualizadoEm }.
// Exclusões viram "lápides" { id, excluido: true, atualizadoEm } para propagar na sincronização.

export const COLECOES = ['config', 'disciplinas', 'topicos', 'estudos', 'simulados', 'tarefas', 'revisoes'];

let dbp = null;
function abrir() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open('deferida', 1);
      r.onupgradeneeded = () => {
        const db = r.result;
        for (const c of COLECOES) if (!db.objectStoreNames.contains(c)) db.createObjectStore(c, { keyPath: 'id' });
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  return dbp;
}

function transacao(cols, modo, fn) {
  return abrir().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(cols, modo);
    const out = {};
    fn(t, out);
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

export const lerTudo = () => transacao(COLECOES, 'readonly', (t, out) => {
  for (const c of COLECOES) t.objectStore(c).getAll().onsuccess = e => { out[c] = e.target.result; };
});

// itens: [{ col, rec }]
export function gravar(itens) {
  if (!itens.length) return Promise.resolve();
  const cols = [...new Set(itens.map(i => i.col))];
  return transacao(cols, 'readwrite', t => {
    for (const { col, rec } of itens) t.objectStore(col).put(rec);
  });
}

export const limparTudo = () => transacao(COLECOES, 'readwrite', t => {
  for (const c of COLECOES) t.objectStore(c).clear();
});
