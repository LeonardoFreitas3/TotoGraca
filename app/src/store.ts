import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'
import {
  ADEPTO_COTA,
  CLUB_TEAM,
  COTA_CODE,
  JORNADA_CODE,
  COTA_VALUE,
  CURRENT_SEASON,
  matchResult,
  type Fine,
  type Jornada,
  type Match,
  type Pick,
  type Staff,
  type Team,
  type User,
} from './types'
import { allRows } from './utils'

// ============================================================
//  Camada de dados ligada ao Supabase, com uma cache local
//  reativa. As páginas continuam a ler de forma síncrona (cache);
//  as escritas vão ao Supabase e depois recarregam a cache.
// ============================================================

interface Cache {
  ready: boolean
  meId: string | null
  meEmail: string | null
  users: User[]
  teams: Team[]
  jornadas: Jornada[]
  matches: Match[]
  tips: { id: string; userId: string; matchId: string; pick: Pick }[]
  fines: Fine[]
  staff: Staff[]
}

let cache: Cache = { ready: false, meId: null, meEmail: null, users: [], teams: [], jornadas: [], matches: [], tips: [], fines: [], staff: [] }

const listeners = new Set<() => void>()
function emit() {
  cache = { ...cache }
  listeners.forEach((l) => l())
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
export function useDB(): Cache {
  return useSyncExternalStore(subscribe, () => cache)
}

// ---------- carregar dados ----------
// Todas as linhas de uma tabela (o servidor só dá 1000 de cada vez), por ordem estável: acaba sempre no id,
// para as páginas não se sobreporem. O total só é pedido na primeira página.
// ponytail: lê tudo, de todas as épocas, a cada atualização (palpites: ~100 linhas por jornada). Quando pesar,
// filtrar por época no servidor ou passar o cálculo dos vencedores para uma função SQL.
const table = (name: string, ...order: string[]) =>
  allRows<any>((from, to) =>
    [...order, 'id'].reduce((q, col) => q.order(col), supabase.from(name).select('*', from ? undefined : { count: 'exact' })).range(from, to))

// Lê tudo do servidor. Só mexe na cache se a leitura correr bem do princípio ao fim: uma falha de rede
// não pode esvaziar o ecrã nem fazer parecer que os palpites desapareceram.
async function fetchAll(): Promise<boolean> {
  const me = cache.meId
  try {
    // sem sessão utilizável (ex.: a renovação falhou por falta de rede) o servidor responderia com tabelas vazias
    const { data } = await supabase.auth.getSession()
    if (!me || data.session?.user.id !== me) return false
    const [profiles, teams, jornadas, matches, tips, fines] = await Promise.all([
      table('profiles'),
      table('teams'),
      table('jornadas'),
      table('matches', 'created_at'), // ordem fixa: "Jogo 1..N" não pode mudar após edições (importação dá o mesmo created_at)
      table('tips'),
      table('fines', 'created_at'), // RLS: admin recebe tudo, jogador só as suas. Por ordem de criação: as do mesmo dia não trocam de sítio
    ])
    const eu = profiles.find((p) => p.id === me)
    if (!eu) {
      // Com sessão válida vê-se sempre o próprio perfil. Se não veio mas vieram equipas, a conta foi apagada: sair.
      // Se veio tudo vazio, o pedido seguiu sem sessão (o servidor não mostra nada a anónimos): fica para a próxima leitura.
      if (teams.length && me === cache.meId) await supabase.auth.signOut()
      return false
    }
    // equipa técnica e emails dos adeptos: o servidor só os dá ao admin, por isso só o admin os pede
    const [staff, contacts]: [any[], { id: string; email: string }[]] = eu.role !== 'admin' ? [[], []] : await Promise.all([
      table('staff'),
      supabase.rpc('adepto_contacts').then((r) => { if (r.error) throw r.error; return r.data as { id: string; email: string }[] }),
    ])
    // saiu ou trocou de conta enquanto lia; ou houve uma escrita a meio, e estes dados podem ser de antes dela
    // (mostrá-los faria o ecrã andar para trás por um instante): a leitura repete-se a seguir
    if (me !== cache.meId || repeat) return false

    const email = new Map(contacts.map((c) => [c.id, c.email]))
    cache.users = profiles.map((p): User => ({ id: p.id, name: p.name, role: p.role, status: p.status, email: email.get(p.id) }))
    cache.teams = teams.map((t): Team => ({ id: t.id, name: t.name, season: t.season }))
    cache.jornadas = jornadas.map((j): Jornada => ({ id: j.id, number: j.number, season: j.season, deadline: j.deadline }))
    cache.matches = matches.map((m): Match => ({
      id: m.id, jornadaId: m.jornada_id, homeTeamId: m.home_team_id, awayTeamId: m.away_team_id,
      homeScore: m.home_score, awayScore: m.away_score, postponed: m.postponed ?? false,
    }))
    cache.tips = tips.map((t) => ({ id: t.id, userId: t.user_id, matchId: t.match_id, pick: t.pick as Pick }))
    cache.fines = fines.map((f): Fine => ({ id: f.id, personId: f.user_id ?? f.staff_id, staff: !f.user_id, code: f.code, amount: Number(f.amount), date: f.date, paid: f.paid, jornadaId: f.jornada_id ?? undefined }))
    cache.staff = staff.map((s): Staff => ({ id: s.id, name: s.name })).sort((a, b) => a.name.localeCompare(b.name))
    emit()
    return true
  } catch (e) {
    console.error('Leitura dos dados falhou:', e)
    return false
  }
}

// Uma leitura de cada vez. Quem pedir a meio junta-se à que está a decorrer; depois de uma escrita (`fresh`)
// a que já ia a caminho pode ter saído do servidor antes da escrita, por isso não é usada e a leitura repete-se.
let loading: Promise<boolean> | null = null
let repeat = false
function loadAll(fresh = false): Promise<boolean> {
  if (loading) { repeat ||= fresh; return loading }
  loading = (async () => {
    try {
      let ok: boolean
      do { repeat = false; ok = await fetchAll() } while (repeat)
      return ok
    } finally { loading = null }
  })()
  return loading
}

// erro do servidor em palavras de gente (sem rede o supabase-js devolve "TypeError: Failed to fetch")
const motivo = (e: { message: string }) => (/fetch|network|load failed/i.test(e.message) ? 'sem ligação à internet' : e.message)

// As escritas do admin passam por aqui (menos o resultado de um jogo, ver `setMatchScore`): se falhar (rede,
// permissões) avisa em vez de falhar calado, e volta a ler os dados para o ecrã mostrar o que ficou mesmo guardado.
async function write<T extends { error: { message: string } | null }>(q: PromiseLike<T>): Promise<T> {
  const r = await q
  if (r.error) alert('Não gravou: ' + motivo(r.error))
  // gravou mas a releitura falhou: o ecrã ficou como estava, e repetir a operação lançava tudo em duplicado
  if (!(await loadAll(true)) && !r.error) alert('Ficou gravado, mas o ecrã não atualizou (ligação fraca). Não repitas: fecha e volta a abrir a app.')
  return r
}

// Palpites e resultados seguem para o servidor um de cada vez, pela ordem em que foram feitos: dois toques
// seguidos no mesmo jogo não se podem cruzar pelo caminho, vale sempre o último.
let fila: Promise<unknown> = Promise.resolve()
function emOrdem<T>(send: () => PromiseLike<T>): Promise<T> {
  const r = fila.then(send, send)
  fila = r
  return r
}

// ---------- arranque / sessão ----------
async function bootstrap() {
  const { data } = await supabase.auth.getSession()
  if (data.session) {
    cache.meId = data.session.user.id
    cache.meEmail = data.session.user.email ?? null
    // sem rede ao abrir: fica em "A ligar…" e volta a tentar, em vez de mandar para o login quem tem sessão
    while (cache.meId && !(await loadAll())) await new Promise((r) => setTimeout(r, 3000))
  }
  cache.ready = true
  emit()
}
bootstrap()

supabase.auth.onAuthStateChange((_event, session) => {
  const newId = session?.user.id ?? null
  cache.meEmail = session?.user.email ?? null
  if (newId !== cache.meId) {
    cache.meId = newId
    if (newId) loadAll()
    else { cache.users = []; cache.teams = []; cache.jornadas = []; cache.matches = []; cache.tips = []; cache.fines = []; cache.staff = []; emit() }
  }
})

// ---------- atualização automática ----------
// A sessão fica guardada pelo Supabase (localStorage); isto só volta a ler os dados.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && cache.meId) loadAll()
})
window.addEventListener('online', () => { if (cache.meId) loadAll() }) // a rede voltou: o ecrã pode estar desatualizado
setInterval(() => { if (cache.meId && document.visibilityState === 'visible') loadAll() }, 5 * 60_000)
export const refresh = () => loadAll()
setInterval(emit, 60_000) // re-render: contagem decrescente e fecho às 09:00 sem recarregar

// ---------- autenticação ----------
// Login por username (nome.apelido). O email é só técnico do Supabase e nunca é mostrado.
const USERNAME_DOMAIN = 'totograca.local'
export function usernameToEmail(input: string): string {
  const s = input.trim()
  return s.includes('@') ? s : `${s.toLowerCase()}@${USERNAME_DOMAIN}`
}
export function usernameFromEmail(email: string | null): string {
  if (!email) return ''
  return email.endsWith('@' + USERNAME_DOMAIN) ? email.slice(0, -(USERNAME_DOMAIN.length + 1)) : email
}
export const currentUsername = () => usernameFromEmail(cache.meEmail)

export function currentUser(): User | null {
  return cache.users.find((u) => u.id === cache.meId) ?? null
}

// captchaToken: Cloudflare Turnstile, só quando VITE_TURNSTILE_SITE_KEY está definido (ver seguranca.sql)
export async function login(usernameOrEmail: string, password: string, captchaToken?: string): Promise<{ ok: boolean; error?: string }> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(usernameOrEmail), password, options: { captchaToken } })
  if (error || !data.session) return { ok: false, error: traduzErro(error?.message ?? 'Erro ao entrar.') }

  cache.meId = data.session.user.id
  cache.meEmail = data.session.user.email ?? null
  await loadAll()
  const me = currentUser()
  if (!me) { // a leitura falhou (rede) ou a conta não tem perfil
    await supabase.auth.signOut(); cache.meId = null; emit()
    return { ok: false, error: 'Não foi possível abrir a tua conta. Tenta outra vez; se continuar, fala com o admin.' }
  }
  // pendente entra (vê a jornada desfocada e trata do perfil); só rejeitado fica de fora
  if (me.status === 'rejected') {
    await supabase.auth.signOut(); cache.meId = null; emit()
    return { ok: false, error: 'Conta desativada. Fala com o admin.' }
  }
  return { ok: true }
}

// Registo de adepto com email real (sem confirmação por link). Fica pendente até o admin aprovar; role 'adepto' é o default na BD.
export async function register(name: string, email: string, password: string, captchaToken?: string): Promise<{ ok: boolean; error?: string }> {
  const nome = name.trim().slice(0, 40)
  if (nome.length < 2) return { ok: false, error: 'Preenche o nome.' }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return { ok: false, error: 'Email inválido.' }
  if (password.length < 8) return { ok: false, error: 'A palavra-passe tem de ter pelo menos 8 caracteres.' }
  const { data, error } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { name: nome }, captchaToken } })
  if (error) return { ok: false, error: traduzErro(error.message) }
  if (!data.session) return { ok: false, error: 'Conta criada, mas falta confirmar o email. Fala com o admin.' }
  cache.meId = data.session.user.id
  cache.meEmail = data.session.user.email ?? null
  await loadAll()
  return { ok: true }
}

export async function logout() {
  await supabase.auth.signOut()
  cache.meId = null
  cache.meEmail = null
  emit()
}

export const currentEmail = () => cache.meEmail

export async function changePassword(newPassword: string): Promise<{ ok: boolean; error?: string }> {
  if (newPassword.length < 6) return { ok: false, error: 'A palavra-passe tem de ter pelo menos 6 caracteres.' }
  const { error } = await supabase.auth.updateUser({ password: newPassword })
  if (error) return { ok: false, error: traduzErro(error.message) }
  return { ok: true }
}

export async function updateMyName(name: string): Promise<{ ok: boolean; error?: string }> {
  if (!name.trim()) return { ok: false, error: 'O nome não pode ficar vazio.' }
  if (!cache.meId) return { ok: false, error: 'Sessão inválida.' }
  const { error } = await supabase.from('profiles').update({ name: name.trim() }).eq('id', cache.meId)
  if (error) return { ok: false, error: 'Não gravou: ' + motivo(error) }
  await loadAll(true)
  return { ok: true }
}

function traduzErro(msg: string): string {
  if (/Invalid login credentials/i.test(msg)) return 'Utilizador ou palavra-passe errados.'
  if (/at least \d+/i.test(msg)) return 'A palavra-passe tem de ter pelo menos 8 caracteres.'
  if (/captcha/i.test(msg)) return 'Verificação anti-robô falhou. Tenta outra vez.'
  if (/rate limit|too many/i.test(msg)) return 'Demasiadas tentativas. Espera um pouco.'
  if (/already registered/i.test(msg)) return 'Já existe uma conta com esse email.'
  if (/invalid.*email/i.test(msg)) return 'Email inválido.'
  return msg
}

// ---------- utilizadores (admin) ----------
// quem aposta: jogadores do plantel e adeptos aprovados
export const approvedUsers = () => cache.users.filter((u) => u.status === 'approved' && u.role !== 'admin')
export const players = () => approvedUsers().filter((u) => u.role === 'user')
export const adeptos = () => approvedUsers().filter((u) => u.role === 'adepto')
// todos os registados como adepto (pagar a 1.ª jornada aprova a conta)
export const allAdeptos = () => cache.users.filter((u) => u.role === 'adepto' && u.status !== 'rejected')
export const everPaid = (userId: string) => cache.fines.some((f) => f.personId === userId && f.code === JORNADA_CODE && f.paid)
export const pendingUsers = () => cache.users.filter((u) => u.status === 'pending')
export async function approveUser(id: string) {
  await write(supabase.from('profiles').update({ status: 'approved' }).eq('id', id))
}

// apaga o login e tudo o que depende dele (perfil, palpites, cotas) — função delete_user em seguranca.sql
export async function deleteUser(id: string) {
  await write(supabase.rpc('delete_user', { uid: id }))
}

// ---------- equipas ----------
export const listTeams = (season = CURRENT_SEASON) =>
  cache.teams.filter((t) => t.season === season).sort((a, b) => a.name.localeCompare(b.name))
export const teamName = (id: string) => cache.teams.find((t) => t.id === id)?.name ?? '?'

export async function addTeam(name: string, season = CURRENT_SEASON) {
  if (!name.trim()) return
  await write(supabase.from('teams').insert({ name: name.trim(), season }))
}
export async function deleteTeam(id: string) {
  await write(supabase.from('teams').delete().eq('id', id))
}

// ---------- jornadas ----------
export const listJornadas = (season = CURRENT_SEASON) =>
  cache.jornadas.filter((j) => j.season === season).sort((a, b) => a.number - b.number)
export const getJornada = (id: string) => cache.jornadas.find((j) => j.id === id) ?? null

// jornada da semana: a primeira ainda aberta. Para adeptos a Taça (número 0) não conta.
export function currentJornada(season = CURRENT_SEASON, skipTaca = currentUser()?.role === 'adepto'): Jornada | null {
  const js = listJornadas(season).filter((j) => !skipTaca || j.number !== 0)
  const open = js.filter((j) => !isLocked(j))
  return open[0] ?? js[js.length - 1] ?? null
}

// Só se aposta na jornada da semana: a primeira ainda aberta
export const canBet = (j: Jornada) => !isLocked(j) && currentJornada(j.season)?.id === j.id

export function nextJornadaNumber(season = CURRENT_SEASON): number {
  const js = listJornadas(season)
  return js.length ? js[js.length - 1].number + 1 : 1
}

export async function addJornada(number: number, deadline: string, season = CURRENT_SEASON): Promise<Jornada | null> {
  const { data } = await write(supabase.from('jornadas').insert({ number, deadline, season }).select().single())
  if (!data) return null
  return { id: data.id, number: data.number, season: data.season, deadline: data.deadline }
}
export async function updateJornadaDeadline(id: string, deadline: string) {
  await write(supabase.from('jornadas').update({ deadline }).eq('id', id))
}
export async function deleteJornada(id: string) {
  await write(supabase.from('jornadas').delete().eq('id', id))
}

// ---------- jogos ----------
export const listMatches = (jornadaId: string) => cache.matches.filter((m) => m.jornadaId === jornadaId)

export async function addMatch(jornadaId: string, homeTeamId: string, awayTeamId: string) {
  await write(supabase.from('matches').insert({ jornada_id: jornadaId, home_team_id: homeTeamId, away_team_id: awayTeamId }))
}
export async function deleteMatch(id: string) {
  await write(supabase.from('matches').delete().eq('id', id))
}
// Chamado ao sair do campo do resultado, por isso devolve o motivo da falha em vez de avisar com um alert:
// o alert tira o foco ao campo onde o admin já está, o que dispararia outra gravação e outro aviso, em cadeia.
export async function setMatchScore(id: string, home: number | null, away: number | null): Promise<string | null> {
  const { error } = await emOrdem(() => supabase.from('matches').update({ home_score: home, away_score: away }).eq('id', id))
  const lido = loadAll(true)
  if (error) return motivo(error) // já, sem esperar pela leitura: sem rede ela leva uns segundos a desistir
  await lido
  return null
}
export async function setMatchPostponed(id: string, postponed: boolean) {
  await write(supabase.from('matches').update({ postponed }).eq('id', id))
}
// jogos que contam para a jornada (sem os adiados)
export const scoredMatches = (jornadaId: string) => listMatches(jornadaId).filter((m) => !m.postponed)
// jogo das Águias: só adeptos veem e apostam; não entra na chave dos jogadores
export const isFansOnly = (m: Match) => teamName(m.homeTeamId) === CLUB_TEAM || teamName(m.awayTeamId) === CLUB_TEAM
export const matchesFor = (userId: string, jornadaId: string) => {
  const role = cache.users.find((u) => u.id === userId)?.role
  return listMatches(jornadaId).filter((m) => role !== 'user' || !isFansOnly(m))
}
export const scoredMatchesFor = (userId: string, jornadaId: string) => matchesFor(userId, jornadaId).filter((m) => !m.postponed)
// jogo "despachado": tem resultado ou foi adiado
export const matchDone = (m: Match) => m.postponed || matchResult(m) !== null

// ---------- palpites ----------
export const getTip = (userId: string, matchId: string) =>
  cache.tips.find((t) => t.userId === userId && t.matchId === matchId) ?? null

export async function setTip(userId: string, matchId: string, pick: Pick): Promise<{ ok: boolean; error?: string }> {
  const { error } = await emOrdem(() => supabase.from('tips').upsert({ user_id: userId, match_id: matchId, pick }, { onConflict: 'user_id,match_id' }))
  loadAll(true) // em segundo plano: a resposta do servidor já se sabe, e sem rede a leitura leva uns segundos a desistir
  // 42501 = recusado pelas regras do servidor (can_bet): a jornada fechou ou ainda não abriu
  if (error) return { ok: false, error: error.code === '42501' ? 'As apostas desta jornada já estão fechadas.' : 'O palpite não ficou guardado. Verifica a ligação à internet e toca outra vez.' }
  // está no servidor: entra já na cache, sem depender da leitura (que pode demorar ou falhar)
  cache.tips = [...cache.tips.filter((t) => t.userId !== userId || t.matchId !== matchId), { id: '', userId, matchId, pick }]
  emit()
  return { ok: true }
}

export function userTipsForJornada(userId: string, jornadaId: string): Record<string, Pick> {
  const ids = listMatches(jornadaId).map((m) => m.id)
  const out: Record<string, Pick> = {}
  cache.tips.filter((t) => t.userId === userId && ids.includes(t.matchId)).forEach((t) => { out[t.matchId] = t.pick })
  return out
}

// ---------- multas (admin) ----------
// month no formato YYYY-MM
// multas e cota mensal (balneário); as cotas de jornada dos adeptos ficam fora
export const listFines = (month: string) =>
  cache.fines.filter((f) => f.date.startsWith(month) && f.code !== JORNADA_CODE).sort((a, b) => a.date.localeCompare(b.date))

// equipa técnica (sem conta)
export const listStaff = () => cache.staff
export const isStaff = (personId: string) => cache.staff.some((s) => s.id === personId)
export async function addStaff(name: string) {
  if (!name.trim()) return
  await write(supabase.from('staff').insert({ name: name.trim() }))
}
export async function deleteStaff(id: string) {
  await write(supabase.from('staff').delete().eq('id', id))
}

const fineRow = (personId: string, code: string, amount: number, date: string) =>
  ({ user_id: isStaff(personId) ? null : personId, staff_id: isStaff(personId) ? personId : null, code, amount, date })

export async function addFine(personIds: string[], code: string, amount: number, date: string): Promise<boolean> {
  return !(await write(supabase.from('fines').insert(personIds.map((id) => fineRow(id, code, amount, date))))).error
}
// lança a cota do mês a plantel e equipa técnica que ainda não a têm (adeptos pagam por jornada, não entram)
export async function addCotaToAll(month: string) {
  const have = new Set(listFines(month).filter((f) => f.code === COTA_CODE).map((f) => f.personId))
  const people = [...players().map((u) => ({ id: u.id, staff: false })), ...cache.staff.map((s) => ({ id: s.id, staff: true }))]
  const rows = people.filter((p) => !have.has(p.id)).map((p) => fineRow(p.id, COTA_CODE, COTA_VALUE, `${month}-01`))
  if (rows.length) await write(supabase.from('fines').insert(rows))
}
// adepto tem a cota desta jornada paga? Espelha can_bet() no servidor.
export const cotaPaid = (userId: string, j: Jornada) => cache.fines.some((f) => f.personId === userId && f.jornadaId === j.id && f.paid)
// admin recebeu o MBWay: cria a linha já paga; desmarcar apaga-a
export async function setAdeptoPaid(userId: string, jornadaId: string, paid: boolean) {
  const { error } = paid
    ? await supabase.from('fines').insert({ ...fineRow(userId, JORNADA_CODE, ADEPTO_COTA, new Date().toISOString().slice(0, 10)), paid: true, jornada_id: jornadaId })
    : await supabase.from('fines').delete().eq('user_id', userId).eq('jornada_id', jornadaId)
  if (error) alert('Não gravou: ' + motivo(error))
  if (paid && !error) await supabase.from('profiles').update({ status: 'approved' }).eq('id', userId).eq('status', 'pending') // 1.º pagamento aprova a conta
  await loadAll(true)
}
// por pagar (todos os meses), mais antigas primeiro
export const unpaidFines = (personId: string) =>
  cache.fines.filter((f) => f.personId === personId && !f.paid).sort((a, b) => a.date.localeCompare(b.date))
export const owedByUser = (userId: string) => unpaidFines(userId).reduce((t, f) => t + f.amount, 0)
export async function setFinePaid(id: string, paid: boolean) {
  await write(supabase.from('fines').update({ paid }).eq('id', id))
}
export async function deleteFine(id: string) {
  await write(supabase.from('fines').delete().eq('id', id))
}

// ---------- lógica ----------
export const isLocked = (j: Jornada) => Date.now() >= new Date(j.deadline).getTime()

export function jornadaHasResults(jornadaId: string): boolean {
  return scoredMatches(jornadaId).some((m) => matchResult(m) !== null)
}
export function jornadaFinished(jornadaId: string): boolean {
  const ms = listMatches(jornadaId)
  return ms.length > 0 && ms.every(matchDone) && scoredMatches(jornadaId).length > 0
}
// última jornada terminada (para o banner da página inicial)
export const lastFinishedJornada = (season = CURRENT_SEASON) =>
  listJornadas(season).filter((j) => jornadaFinished(j.id)).at(-1) ?? null

export interface ScoreResult { answered: number; total: number; correct: number; wrong: number; isWinner: boolean }

export function userScore(userId: string, jornadaId: string): ScoreResult {
  const ms = scoredMatchesFor(userId, jornadaId)
  const tips = userTipsForJornada(userId, jornadaId)
  let correct = 0, wrong = 0, answered = 0
  ms.forEach((m) => {
    const res = matchResult(m)
    const pick = tips[m.id]
    if (pick) answered++
    if (res && pick) { if (pick === res) correct++; else wrong++ }
  })
  const isWinner = jornadaFinished(jornadaId) && answered === ms.length && ms.length > 0 && correct === ms.length
  return { answered, total: ms.length, correct, wrong, isWinner }
}

export function winnersForJornada(jornadaId: string): User[] {
  if (!jornadaFinished(jornadaId)) return []
  return cache.users
    .filter((u) => u.status === 'approved')
    .filter((u) => userScore(u.id, jornadaId).isWinner)
}

export interface SeasonRow { user: User; wins: number }
export function seasonRanking(season = CURRENT_SEASON): SeasonRow[] {
  const finished = listJornadas(season).filter((j) => jornadaFinished(j.id))
  const rows = cache.users
    .filter((u) => u.status === 'approved' && u.role !== 'admin')
    .map((user) => ({
      user,
      wins: finished.filter((j) => userScore(user.id, j.id).isWinner).length,
    }))
  return rows.sort((a, b) => b.wins - a.wins || a.user.name.localeCompare(b.user.name))
}

// helper de prazos (sábado às 09:00) — usado pelo admin ao criar jornadas
export function nextSaturday9(from = new Date()): string {
  const d = new Date(from)
  const day = d.getDay()
  let add = (6 - day + 7) % 7
  if (add === 0 && (d.getHours() > 9 || (d.getHours() === 9 && d.getMinutes() > 0))) add = 7
  d.setDate(d.getDate() + add)
  d.setHours(9, 0, 0, 0)
  return d.toISOString()
}
