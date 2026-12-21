// Asserts da leitura por páginas (allRows em src/utils.ts): o servidor corta cada resposta a 1000 linhas
// e a app tem de ir buscar as restantes. Uso: node scripts/rows.check.mjs
import assert from 'node:assert/strict'
import { allRows } from '../src/utils.ts'

// servidor de mentira: `total` linhas, no máximo `cap` por resposta, total só na primeira página (como a app pede)
function server(total, cap) {
  let calls = 0
  const page = async (from, to) => {
    calls++
    const n = Math.max(0, Math.min(to + 1, from + cap, total) - from)
    return { data: Array.from({ length: n }, (_, i) => from + i), error: null, count: from ? null : total }
  }
  return { page, calls: () => calls }
}

// [linhas na tabela, corte do servidor]: abaixo, em cima e acima do corte; corte mais baixo e mais alto que a página
for (const [total, cap] of [[0, 1000], [7, 1000], [1000, 1000], [1075, 1000], [3200, 1000], [1075, 500], [1075, 5000]]) {
  const s = server(total, cap)
  assert.deepEqual(await allRows(s.page), Array.from({ length: total }, (_, i) => i), `${total} linhas com corte a ${cap}`)
  assert.equal(s.calls(), Math.max(1, Math.ceil(total / Math.min(cap, 1000))), `pedidos a mais: ${total} linhas, corte ${cap}`)
}

// erro numa página → falha tudo (nunca meia tabela)
await assert.rejects(allRows(async (from) => (from ? { data: null, error: new Error('rede') } : { data: [1], error: null, count: 2 })))
// tabela que encolhe a meio da leitura não fica em ciclo
assert.deepEqual(await allRows(async (from) => ({ data: from ? [] : [1], error: null, count: from ? null : 5 })), [1])
// sem total na resposta: continua até vir uma página vazia
assert.deepEqual(await allRows(async (from) => ({ data: from < 3 ? [from] : [], error: null }), 1), [0, 1, 2])

console.log('ok — leitura por páginas')
