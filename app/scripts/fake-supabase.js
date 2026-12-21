// Supabase de mentira, para testar a app em local SEM tocar na base de dados de produção (não há staging).
// Só serve em desenvolvimento: a app não o importa e não vai no build.
//
// Uso: `npm run dev`, abrir http://localhost:3005/login e, na consola do browser:
//   await import('/scripts/fake-supabase.js')
// A partir daí os pedidos ao Supabase (dados e login) são respondidos aqui, com dados inventados, até a página ser
// recarregada. Entra-se com qualquer nome e palavra-passe: "admin" entra como admin, o resto como "Jogador Teste".
// Terminar sessão na app antes de recarregar: a sessão falsa fica guardada no browser e não vale no servidor real.
//
// window.__fake = { db, state, ME, ADMIN, uid, frame }
//   state.failReads = true            leituras falham (sem rede)
//   state.failWrites = 'network'|'rls' escritas falham (sem rede | recusadas pelas regras do servidor)
//   state.anon = true                 o servidor responde como a um anónimo (tudo vazio)
//   state.cap                         máximo de linhas por resposta (1000, como o Supabase)
//   state.latency                     atraso de cada pedido, em ms
//   state.seen / state.log            pedidos recebidos; state.alerts: textos dos alert() da app (confirm() diz sempre sim)
//   frame()                           abre a app numa moldura já com este servidor: testa o arranque com sessão guardada
if (!window.__fake) {
  const realFetch = window.fetch.bind(window)
  const day = 86400000, now = Date.now()
  const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
  const ME = uid(1), ADMIN = uid(2)
  const iso = (ms) => new Date(ms).toISOString()
  const created = iso(now - 80 * day)

  // ---------- dados inventados: 22 contas, 12 jornadas (9 fechadas com resultados), mais de 1000 palpites ----------
  const db = { profiles: [], teams: [], jornadas: [], matches: [], tips: [], fines: [], staff: [] }
  db.profiles.push({ id: ME, name: 'Jogador Teste', role: 'user', status: 'approved', created_at: created })
  db.profiles.push({ id: ADMIN, name: 'admin', role: 'admin', status: 'approved', created_at: created })
  for (let i = 1; i <= 20; i++) db.profiles.push({ id: uid(100 + i), name: `Colega ${String(i).padStart(2, '0')}`, role: 'user', status: 'approved', created_at: created })
  const TEAMS = ['Antas FC', 'GFC Pousa', 'Fão', 'FC Tadim', 'Sequeirense', 'AD Carreira', 'Granja FC', 'Os Ceramistas', 'Realense FC', 'Parada de Tibães', 'AC Panoiense FC', 'Estrelas do Faro', 'Dumiense FC B', 'Ass. Merelim S. Paio', 'Águias da Graça']
  TEAMS.forEach((name, i) => db.teams.push({ id: uid(200 + i), name, season: '2026/2027', created_at: created }))
  const result = (m) => (m.home_score > m.away_score ? 'V1' : m.home_score < m.away_score ? 'V2' : 'X')
  const PICKS = ['V1', 'X', 'V2']
  let tipN = 0
  for (let n = 1; n <= 12; n++) {
    const closed = n <= 9
    db.jornadas.push({ id: uid(300 + n), number: n, season: '2026/2027', deadline: iso(closed ? now - (10 - n) * 7 * day : now + 3 * day + (n - 10) * 7 * day), created_at: created })
    for (let k = 0; k < 7; k++) { // o 7.º jogo é o da Águias (só adeptos)
      const m = { id: uid(1000 + n * 10 + k), jornada_id: uid(300 + n), home_team_id: uid(200 + (k === 6 ? 14 : (n + k * 2) % 14)), away_team_id: uid(200 + (n + k * 2 + 1) % 14), home_score: closed ? (n + k) % 4 : null, away_score: closed ? (k * 2 + n) % 3 : null, postponed: false, created_at: created }
      db.matches.push(m)
      if (!closed || k === 6) continue
      db.profiles.filter((p) => p.role === 'user').forEach((p, pi) => {
        const pick = n === 9 && p.name === 'Colega 01' ? result(m) : PICKS[(pi + k + n) % 3] // Colega 01 vence a jornada 9
        db.tips.push({ id: uid(100000 + tipN++), user_id: p.id, match_id: m.id, pick, created_at: created })
      })
    }
  }
  // os dois palpites do Jogador Teste na jornada aberta ficam para lá da linha 1000 (ids no fim da ordem)
  const j10 = db.matches.filter((m) => m.jornada_id === uid(310))
  db.tips.push({ id: 'ffffffff-0000-4000-8000-000000000001', user_id: ME, match_id: j10[0].id, pick: 'V1', created_at: iso(now - day) })
  db.tips.push({ id: 'ffffffff-0000-4000-8000-000000000002', user_id: ME, match_id: j10[1].id, pick: 'X', created_at: iso(now - day) })
  const month = new Date().toISOString().slice(0, 7)
  db.fines.push({ id: uid(5001), user_id: ME, staff_id: null, code: 'COTA', amount: 5, date: `${month}-01`, paid: false, jornada_id: null, created_at: created })
  db.fines.push({ id: uid(5002), user_id: ME, staff_id: null, code: 'A', amount: 1, date: `${month}-03`, paid: true, jornada_id: null, created_at: created })
  db.staff.push({ id: uid(6001), name: 'Mister Teste', created_at: created })

  const state = { user: null, latency: 150, cap: 1000, failReads: false, failWrites: null, anon: false, log: [], seen: [], alerts: [], blocked: [] }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')

  // ---------- login ----------
  const session = (id) => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const user = { id, aud: 'authenticated', role: 'authenticated', email: id === ADMIN ? 'admin@totograca.local' : 'teste@totograca.local', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: created }
    return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', aud: 'authenticated', email: user.email, exp, iat: exp - 3600 })}.falso`, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'falso-refresh', user }
  }
  async function auth(u, init) {
    await sleep(state.latency)
    const p = u.pathname.split('/auth/v1/')[1]
    state.seen.push('AUTH ' + p)
    if (p === 'token') {
      const body = JSON.parse(init?.body ?? '{}')
      if (u.searchParams.get('grant_type') === 'password') state.user = /^admin@/.test(body.email) ? ADMIN : ME
      if (!state.user) return json(400, { code: 400, error_code: 'invalid_grant', msg: 'Invalid Refresh Token' })
      return json(200, session(state.user))
    }
    if (p === 'logout') { state.user = null; return new Response(null, { status: 204 }) }
    if (p === 'user') return json(200, session(state.user ?? ME).user)
    return json(404, { msg: 'falso: ' + p })
  }

  // ---------- dados (o essencial do PostgREST e das regras RLS do projeto) ----------
  // quem pede: o "sub" do token que vem no pedido (a chave anónima não tem)
  const who = (init) => {
    try {
      const t = new Headers(init?.headers).get('Authorization')?.split(' ')[1]?.split('.')[1]
      return t ? JSON.parse(atob(t.replace(/-/g, '+').replace(/_/g, '/'))).sub ?? null : null
    } catch { return null }
  }
  const visible = (name, me) => {
    if (!me) return [] // sem sessão o servidor não mostra nada
    const admin = me === ADMIN
    const active = db.profiles.some((p) => p.id === me && (p.status === 'approved' || p.role === 'admin'))
    if (name === 'staff') return admin ? db.staff : []
    if (name === 'fines') return admin ? db.fines : db.fines.filter((f) => f.user_id === me)
    if (name === 'profiles') return active ? db.profiles : db.profiles.filter((p) => p.id === me)
    if (name === 'tips') return active ? db.tips : db.tips.filter((t) => t.user_id === me)
    return db[name]
  }
  const match = (u) => {
    const fs = [...u.searchParams].filter(([k, v]) => !['select', 'order', 'offset', 'limit', 'on_conflict', 'columns'].includes(k) && v.startsWith('eq.'))
    return (r) => fs.every(([k, v]) => String(r[k]) === v.slice(3))
  }
  const refused = (name) => json(403, { code: '42501', details: null, hint: null, message: `new row violates row-level security policy for table "${name}"` })
  const DEFAULTS = { matches: { home_score: null, away_score: null, postponed: false }, fines: { paid: false, jornada_id: null, user_id: null, staff_id: null } }
  let seq = 0
  async function rest(u, init) {
    const method = (init?.method ?? 'GET').toUpperCase()
    const name = u.pathname.split('/rest/v1/')[1]
    const h = new Headers(init?.headers)
    const prefer = h.get('Prefer') ?? '', accept = h.get('Accept') ?? ''
    const me = state.anon ? null : who(init)
    state.seen.push(`${method} ${name}`)
    await sleep(state.latency)
    const read = method === 'GET' || method === 'HEAD' || name.startsWith('rpc/')
    if (read ? state.failReads : state.failWrites === 'network') throw new TypeError('Failed to fetch')
    if (name === 'rpc/adepto_contacts') return json(200, [])
    if (!db[name]) return json(404, { code: 'PGRST205', message: 'tabela falsa em falta: ' + name })
    if (read) {
      const order = (u.searchParams.get('order') ?? '').split(',').filter(Boolean).map((o) => o.split('.'))
      const rows = visible(name, me).filter(match(u)).sort((a, b) => { for (const [c, d] of order) { if (a[c] !== b[c]) return (a[c] < b[c] ? -1 : 1) * (d === 'desc' ? -1 : 1) } return 0 })
      const offset = Number(u.searchParams.get('offset') ?? 0)
      const page = rows.slice(offset, offset + Math.min(Number(u.searchParams.get('limit') ?? Infinity), state.cap))
      const counted = /count=exact/.test(prefer)
      state.log.push(`${name} offset=${offset} -> ${page.length}${counted ? ` (total ${rows.length})` : ''}`)
      return json(200, page, { 'Content-Range': `${page.length ? `${offset}-${offset + page.length - 1}` : '*'}/${counted ? rows.length : '*'}` })
    }
    if (state.failWrites === 'rls') return refused(name)
    const body = init?.body ? JSON.parse(init.body) : null
    state.log.push(`${method} ${name} ${body && body.pick ? body.pick : ''}`)
    if (method === 'POST') {
      const out = []
      for (const r of (Array.isArray(body) ? body : [body]).map((r) => ({ ...r }))) {
        if (name === 'tips') { // can_bet: só o próprio e só com a jornada aberta; palpite repetido atualiza (upsert)
          const j = db.jornadas.find((j) => j.id === db.matches.find((m) => m.id === r.match_id)?.jornada_id)
          if (!j || new Date(j.deadline).getTime() <= Date.now() || r.user_id !== me) return refused(name)
          const old = db.tips.find((t) => t.user_id === r.user_id && t.match_id === r.match_id)
          if (old) { old.pick = r.pick; out.push(old); continue }
        }
        const row = { id: 'ffffffff-1111-4000-8000-' + String(++seq).padStart(12, '0'), created_at: iso(Date.now()), ...(DEFAULTS[name] ?? {}), ...r }
        db[name].push(row); out.push(row)
      }
      if (/return=representation/.test(prefer)) return json(201, /vnd\.pgrst\.object/.test(accept) ? out[0] : out)
      return new Response('', { status: 201 })
    }
    if (method === 'PATCH') { db[name].filter(match(u)).forEach((r) => Object.assign(r, body)); return new Response(null, { status: 204 }) }
    if (method === 'DELETE') { const m = match(u); db[name] = db[name].filter((r) => !m(r)); return new Response(null, { status: 204 }) }
    return json(405, { message: 'falso: ' + method })
  }

  const fake = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const u = new URL(url, location.href)
    if (u.pathname.startsWith('/rest/v1/')) return rest(u, init)
    if (u.pathname.startsWith('/auth/v1/')) return auth(u, init)
    // nada segue para o Supabase verdadeiro enquanto isto estiver instalado
    if (/supabase/.test(u.hostname)) { state.blocked.push(u.pathname); return json(500, { message: 'bloqueado pelo servidor falso' }) }
    return realFetch(input, init)
  }
  window.fetch = fake
  window.alert = (m) => { state.alerts.push(String(m)) }
  window.confirm = () => true

  // A app arranca dentro de uma moldura que já tem este servidor instalado (numa página normal só dá para o
  // instalar depois de a app arrancar): serve para testar a abertura da app com uma sessão já guardada.
  const frame = () => {
    document.getElementById('fake-frame')?.remove()
    const f = document.createElement('iframe')
    f.id = 'fake-frame'
    f.style.cssText = 'position:fixed;right:0;top:0;width:375px;height:640px;border:2px solid #c00;z-index:99;background:#fff'
    document.body.appendChild(f)
    const patch = () => { try { const w = f.contentWindow; if (w && w.fetch !== fake) { w.fetch = fake; w.alert = window.alert; w.confirm = window.confirm } } catch { /* a navegar */ } }
    patch()
    f.src = '/'
    const t = setInterval(patch, 0)
    setTimeout(() => clearInterval(t), 20000)
    return f
  }

  window.__fake = { db, state, ME, ADMIN, uid, frame }
  console.log(`Supabase falso instalado: ${db.profiles.length} contas, ${db.jornadas.length} jornadas, ${db.matches.length} jogos, ${db.tips.length} palpites`)
}
