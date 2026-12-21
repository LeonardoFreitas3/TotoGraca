export function fmtDeadline(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('pt-PT', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function fmtShort(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' })
}

// para o <input type="datetime-local"> (hora local, sem timezone)
export function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function fromLocalInput(value: string): string {
  return new Date(value).toISOString()
}

export function countdownText(iso: string): string {
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return 'Apostas fechadas'
  const mins = Math.floor(ms / 60000)
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const m = mins % 60
  if (days > 0) return `Fecha em ${days}d ${hours}h`
  if (hours > 0) return `Fecha em ${hours}h ${m}m`
  return `Fecha em ${m}m`
}

// O servidor corta cada resposta (max-rows do PostgREST, 1000 por omissão): pede página a página até ter tudo.
// `page(from, to)` devolve as linhas desse intervalo e, pelo menos na primeira página, o total (`count`).
export async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown; count?: number | null }>,
  size = 1000,
): Promise<T[]> {
  const rows: T[] = []
  let total = Infinity
  while (rows.length < total) {
    const { data, error, count } = await page(rows.length, rows.length + size - 1)
    if (error || !data) throw error ?? new Error('Resposta sem dados')
    if (count != null) total = count
    rows.push(...data)
    if (!data.length) break // a tabela encolheu a meio: não esperar por linhas que já não existem
  }
  return rows
}

// ponytail: jornada 0 = Taça; se vierem mais eliminatórias a meio da época, passar a coluna `name` + ordenar por deadline
export const jornadaLabel = (j: { number: number }) => (j.number === 0 ? 'Taça' : `Jornada ${j.number}`)
