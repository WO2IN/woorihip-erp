/**
 * 기능 연결도(/system-map) 데이터를 코드에서 자동으로 만든다.
 *
 * 1) 화면 = app/ 아래 page.tsx (이름·메뉴는 lib/nav.ts 기준)
 * 2) 화면이 부르는 서버 기능 = 화면 코드(가져오는 파일 전부)의 '/api/...' 주소와 method
 * 3) 서버 기능이 다루는 데이터 = route.ts 의 GET/POST… 에서 lib/records 저장 함수까지 따라가 찾은 컬렉션·설정 키
 * 4) A 화면이 쓰는 데이터를 B 화면이 읽으면 A → B
 *
 * 결과: lib/generated/feature-map.json (빌드 전에 자동 실행: npm run build 의 prebuild)
 * 사용: node scripts/gen-feature-map.mjs
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = process.env.FEATURE_MAP_OUT || path.join(ROOT, 'lib/generated/feature-map.json')
const RECORDS_FILE = path.join(ROOT, 'lib/records.ts')

/** lib/records 저장 함수: 이름 → 읽기/쓰기 */
const PRIMITIVES = {
  listRecords: 'r', findRecords: 'r', getSetting: 'r',
  insertRecord: 'w', insertRecordPrepared: 'w', putRecord: 'w', patchRecord: 'w', patchRecordsWhere: 'w',
  deleteRecord: 'w', deleteRecordsWhere: 'w', replaceRecords: 'w', setSetting: 'w',
}
/** 거의 모든 화면이 건드리는 기록(작업 기록)과 업체 · 품목 기준 목록, 결재(화면마다 자기 결재만 골라 씀). 연결선으로 그리지 않고 '공통'으로 보여 준다. */
const ALWAYS_COMMON = new Set(['auditLogs', 'approvals','config:companies', 'config:products', 'config:document-types', 'config:materials', 'config:specifications'])
/** 화면 수의 이 비율보다 많은 화면이 쓰는 데이터도 '공통'으로 뺀다. */
const COMMON_RATIO = 0.45
const HTTP = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

// ─── 파일 읽기 ───────────────────────────────────────────────────────────────

const fileCache = new Map()
function source(file) {
  if (!fileCache.has(file)) fileCache.set(file, fs.existsSync(file) ? stripComments(fs.readFileSync(file, 'utf8')) : '')
  return fileCache.get(file)
}

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) out.push(full)
  }
  return out
}

/** 주석을 지운다. 문자열·템플릿 안의 // 는 그대로 둔다. */
function stripComments(src) {
  let out = ''
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = src[i + 1]
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i++; out += '\n'; continue }
    if (c === '/' && n === '*') { i += 2; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') out += '\n'; i++ } i++; continue }
    if (c === '"' || c === "'" || c === '`') {
      const q = c; out += c; i++
      while (i < src.length && src[i] !== q) { if (src[i] === '\\') { out += src[i++] } out += src[i++] }
      out += q; continue
    }
    out += c
  }
  return out
}

// ─── import 풀기 ─────────────────────────────────────────────────────────────

function resolveSpec(from, spec) {
  let base
  if (spec.startsWith('@/')) base = path.join(ROOT, spec.slice(2))
  else if (spec.startsWith('.')) base = path.resolve(path.dirname(from), spec)
  else return null
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand
  }
  return null
}

const importCache = new Map()
/** 파일의 import: [{ file, local, imported, typeOnly }] (namespace/default 포함) */
function imports(file) {
  if (importCache.has(file)) return importCache.get(file)
  const src = source(file), list = []
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g
  let m
  while ((m = re.exec(src))) {
    const target = resolveSpec(file, m[4])
    if (!target) continue
    const typeOnly = !!m[2]
    const clause = m[3].trim()
    if (m[1] === 'export' && clause === '*') { list.push({ file: target, local: '*', imported: '*', typeOnly, reexport: true }); continue }
    const named = clause.match(/\{([\s\S]*)\}/)
    if (named) {
      for (const part of named[1].split(',')) {
        const p = part.trim(); if (!p) continue
        const t = p.startsWith('type ')
        const [imp, loc] = p.replace(/^type\s+/, '').split(/\s+as\s+/)
        list.push({ file: target, local: (loc ?? imp).trim(), imported: imp.trim(), typeOnly: typeOnly || t, reexport: m[1] === 'export' })
      }
    }
    const def = clause.replace(/\{[\s\S]*\}/, '').replace(/,/g, ' ').trim()
    if (def && m[1] === 'import') {
      const ns = def.match(/\*\s+as\s+(\w+)/)
      if (ns) list.push({ file: target, local: ns[1], imported: '*', typeOnly })
      else if (/^\w+$/.test(def)) list.push({ file: target, local: def, imported: 'default', typeOnly })
    }
  }
  // 동적 import('...')
  const dyn = /import\(\s*['"]([^'"]+)['"]\s*\)/g
  while ((m = dyn.exec(src))) { const t = resolveSpec(file, m[1]); if (t) list.push({ file: t, local: '', imported: '*', typeOnly: false }) }
  importCache.set(file, list)
  return list
}

/** 화면 하나가 가져오는 파일 전부 (자기 포함) */
function closure(entry) {
  const seen = new Set(), stack = [entry]
  while (stack.length) {
    const f = stack.pop()
    if (seen.has(f)) continue
    seen.add(f)
    for (const imp of imports(f)) if (!imp.typeOnly && !seen.has(imp.file)) stack.push(imp.file)
  }
  return seen
}

// ─── 최상위 선언 나누기 ───────────────────────────────────────────────────────

const chunkCache = new Map()
/** 0열에서 시작하는 줄로 파일을 나눠, 이름 있는 선언(function/const/let/class)마다 { body, params } */
function chunks(file) {
  if (chunkCache.has(file)) return chunkCache.get(file)
  const map = new Map()
  const lines = source(file).split('\n')
  let cur = null
  const flush = () => { if (cur) { const prev = map.get(cur.name); map.set(cur.name, { body: (prev ? prev.body + '\n' : '') + cur.lines.join('\n'), params: cur.params }) } }
  for (const line of lines) {
    const top = /^[A-Za-z@]/.test(line)
    if (top) {
      const d = line.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?\s+(\w+)|(?:const|let|var)\s+(\w+)|class\s+(\w+))/)
      if (d) { flush(); cur = { name: d[1] ?? d[2] ?? d[3], lines: [line], params: [] }; continue }
      if (!/^(?:\}|\)|\])/.test(line)) { flush(); cur = null; continue }
    }
    if (cur) cur.lines.push(line)
  }
  flush()
  for (const [, c] of map) { const p = paramsOf(c.body); c.params = p.names; c.defaults = p.defaults }
  chunkCache.set(file, map)
  return map
}

function paramsOf(body) {
  const m = body.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?\s+\w+\s*(?:<[^(]*>)?\s*\(|(?:const|let|var)\s+\w+\s*(?::[^=]+)?=\s*(?:async\s+)?(?:<[^(]*>)?\s*\()/)
  if (!m) return { names: [], defaults: [] }
  const args = splitArgs(body, m.index + m[0].length - 1)
  return {
    names: args.map((a) => (a.trim().match(/^(?:\.\.\.)?([A-Za-z_$][\w$]*)/) ?? [])[1] ?? null),
    defaults: args.map((a) => (a.match(/=\s*(['"])([^'"]*)\1\s*$/) ?? [])[2]),
  }
}

/** body[open] === '(' 부터 짝이 맞는 ')' 까지 최상위 쉼표로 나눈 인자들 */
function splitArgs(body, open) {
  const args = []
  let depth = 0, start = open + 1, q = null
  for (let i = open; i < body.length; i++) {
    const c = body[i]
    if (q) { if (c === '\\') i++; else if (c === q) q = null; continue }
    if (c === '"' || c === "'" || c === '`') { q = c; continue }
    if (c === '(' || c === '{' || c === '[') depth++
    else if (c === ')' || c === '}' || c === ']') {
      depth--
      if (depth === 0) { const last = body.slice(start, i); if (last.trim()) args.push(last); return args }
    } else if (c === ',' && depth === 1) { args.push(body.slice(start, i)); start = i + 1 }
  }
  return args
}

// ─── 이름 풀기 ───────────────────────────────────────────────────────────────

/** file 에서 name 이 가리키는 선언 위치 { file, name } (re-export 따라감) */
function locate(file, name, depth = 0) {
  if (depth > 6) return null
  if (chunks(file).has(name)) return { file, name }
  for (const imp of imports(file)) {
    if (imp.local === name && imp.imported !== '*' && imp.imported !== 'default') return locate(imp.file, imp.imported, depth + 1)
    if (imp.reexport && imp.local === '*') { const hit = locate(imp.file, name, depth + 1); if (hit) return hit }
  }
  return null
}

/** 문자열 상수 값: const X = 'abc' (as const 포함) */
function constValue(file, name) {
  const at = locate(file, name)
  if (!at) return null
  const m = chunks(at.file).get(at.name).body.match(/^(?:export\s+)?const\s+\w+\s*(?::[^=]+)?=\s*(['"`])([^'"`$]*)\1/)
  return m ? m[2] : null
}

/** const X = { a: { field: 'v' }, … } → { a: 'v', … } */
function constTable(file, name, field) {
  const at = locate(file, name)
  if (!at) return null
  const table = {}, re = new RegExp(`(\\w+)\\s*:\\s*\\{[^{}]*?\\b${field}\\s*:\\s*['"]([^'"]+)['"]`, 'g')
  let m
  while ((m = re.exec(chunks(at.file).get(at.name).body))) table[m[1]] = m[2]
  return Object.keys(table).length ? table : null
}

/** 인자 글자 → { key } | { param: i, pre, post, table? } | null */
function argKey(file, text, params) {
  const t = text.trim()
  let m
  if ((m = t.match(/^([A-Za-z_$][\w$]*)\[\s*(\w+)\s*\]\.(\w+)$/))) {
    const table = constTable(file, m[1], m[3]), i = params.indexOf(m[2])
    return table && i >= 0 ? { param: i, pre: '', post: '', table } : null
  }
  if ((m = t.match(/^(['"])([^'"]*)\1$/))) return { key: m[2] }
  if ((m = t.match(/^`([^`$]*)`$/))) return { key: m[1] }
  if ((m = t.match(/^`([^`$]*)\$\{\s*(\w+)\s*\}([^`$]*)`$/))) {
    const i = params.indexOf(m[2])
    return i >= 0 ? { param: i, pre: m[1], post: m[3] } : null
  }
  if ((m = t.match(/^([A-Za-z_$][\w$]*)$/))) {
    const i = params.indexOf(m[1])
    if (i >= 0) return { param: i, pre: '', post: '' }
    const v = constValue(file, m[1])
    return v ? { key: v } : null
  }
  return null
}

const KEYWORDS = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'typeof', 'await', 'new', 'import', 'super', 'constructor'])

const accessCache = new Map()
/**
 * 선언 하나가 (따라 들어간 함수까지) 건드리는 데이터.
 * [{ key, mode }] 또는 아직 인자에 달린 [{ param, pre, post, mode }]
 */
function accesses(file, name, stack = new Set()) {
  const id = `${file}#${name}`
  if (accessCache.has(id)) return accessCache.get(id)
  if (stack.has(id) || file === RECORDS_FILE) return []
  stack.add(id)
  const chunk = chunks(file).get(name)
  if (!chunk) return []
  const body = chunk.body, out = []
  const re = /([A-Za-z_$][\w$]*)\s*(?:<[^()]*?>)?\s*\(/g
  let m
  while ((m = re.exec(body))) {
    const callee = m[1]
    if (KEYWORDS.has(callee) || callee === name) continue
    const prev = body[m.index - 1]
    if (prev === '.' || /\w/.test(prev ?? '')) continue
    const open = m.index + m[0].length - 1
    const target = locate(file, callee)
    if (!target) continue
    if (target.file === RECORDS_FILE) {
      const mode = PRIMITIVES[target.name]
      if (!mode) continue
      const [first] = splitArgs(body, open)
      const k = first ? argKey(file, first, chunk.params) : null
      if (k) out.push({ ...k, mode, ...(k.param !== undefined ? { def: chunk.defaults[k.param] } : {}) })
      continue
    }
    const inner = accesses(target.file, target.name, stack)
    if (!inner.length) continue
    const args = inner.some((a) => a.param !== undefined) ? splitArgs(body, open) : []
    for (const a of inner) {
      if (a.param === undefined) { out.push(a); continue }
      const arg = args[a.param]
      const k = arg ? argKey(file, arg, chunk.params) : a.def !== undefined ? { key: a.def } : null
      const fill = (v) => (a.table ? a.table[v] : a.pre + v + a.post)
      if (k?.key !== undefined) { const v = fill(k.key); if (v) out.push({ key: v, mode: a.mode }) }
      else if (k) out.push({ ...a, param: k.param, pre: a.pre + k.pre, post: k.post + a.post, def: chunk.defaults[k.param] })
      else if (a.table) for (const v of Object.values(a.table)) out.push({ key: v, mode: a.mode })
    }
  }
  stack.delete(id)
  const uniq = [...new Map(out.map((a) => [JSON.stringify(a), a])).values()]
  accessCache.set(id, uniq)
  return uniq
}

const resolved = (list) => list.filter((a) => a.key !== undefined && a.key !== '')

// ─── 서버 기능(API) ──────────────────────────────────────────────────────────

const apiRoutes = walk(path.join(ROOT, 'app/api'))
  .filter((f) => /[\\/]route\.ts$/.test(f))
  .map((file) => {
    const segs = path.relative(path.join(ROOT, 'app'), path.dirname(file)).split(path.sep)
    const handlers = {}
    for (const method of HTTP) if (chunks(file).has(method)) handlers[method] = resolved(accesses(file, method))
    return { file, segs, handlers }
  })

/** '/api/a/b' (끝이 ${…} 였으면 open=true) → 가장 잘 맞는 route */
function matchRoute(url, open) {
  const segs = url.replace(/^\//, '').replace(/\/$/, '').split('/')
  if (open) segs.push('*')
  let best = null, bestScore = -1
  for (const r of apiRoutes) {
    if (r.segs.length !== segs.length) continue
    let score = 0, ok = true
    for (let i = 0; i < segs.length; i++) {
      if (r.segs[i] === segs[i]) score += 2
      else if (/^\[.*\]$/.test(r.segs[i])) score += 1
      else { ok = false; break }
    }
    if (ok && score > bestScore) { best = r; bestScore = score }
  }
  if (best || segs.length < 2) return best
  return matchRoute(segs.slice(0, open ? -2 : -1).join('/'), false)
}

/** 파일 안의 API 호출: [{ route, methods }] */
function apiCalls(file) {
  const src = source(file), out = []
  const re = /(['"`])(\/api\/[A-Za-z0-9_\-/.[\]]*)(\$\{)?/g
  let m
  while ((m = re.exec(src))) {
    const url = m[2].split('?')[0]
    const route = matchRoute(url, !!m[3] || url.endsWith('/'))
    if (!route) continue
    const win = src.slice(m.index, m.index + 400)
    const meth = win.match(/method\s*:\s*['"`]?(POST|PUT|PATCH|DELETE)/)
    const loose = !meth && /\bmethod\s*[:,}]/.test(win)
    out.push({ route, methods: meth ? [meth[1]] : loose ? HTTP.slice(1) : ['GET'] })
  }
  return out
}

// ─── 화면 ────────────────────────────────────────────────────────────────────

process.removeAllListeners('warning') // lib/nav.ts 를 바로 읽을 때 나오는 모듈 형식 경고
const { NAV, pageLabelFor } = await import(path.join(ROOT, 'lib/nav.ts'))

const pageFiles = walk(path.join(ROOT, 'app')).filter((f) => /[\\/]page\.tsx$/.test(f) && !f.includes(`${path.sep}api${path.sep}`))
const nodes = new Map()
function routeOf(file) {
  const rel = path.relative(path.join(ROOT, 'app'), path.dirname(file)).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s))
  while (rel.length && /^\[.*\]$/.test(rel[rel.length - 1])) rel.pop()
  return '/' + rel.join('/')
}

const hrefs = NAV.flatMap((s) => [...(s.href ? [{ href: s.href, item: s, section: s }] : []), ...(s.children ?? []).map((c) => ({ href: c.href, item: c, section: s }))])
  .filter((h) => h.href).map((h) => ({ ...h, href: h.href.split('?')[0] }))

function sectionOf(route) {
  const hits = hrefs.filter((h) => route === h.href || (h.href !== '/' && route.startsWith(h.href + '/')))
  if (hits.length) return hits.sort((a, b) => b.href.length - a.href.length)[0]
  if (route === '/') return hrefs.find((h) => h.href === '/')
  const first = route.split('/')[1]
  const counts = new Map()
  for (const h of hrefs) if (h.href.split('/')[1] === first) counts.set(h.section, (counts.get(h.section) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])[0]
  return top ? { section: top[0], item: null } : null
}

/** 다른 주소로 보내기만 하는 화면 (예전 주소) */
function isRedirect(file) { const src = source(file); return /\bredirect\(/.test(src) && !/(return|=>)\s*\(?\s*<[A-Za-z]/.test(src) }

function soonPage(file) { return /ComingSoon/.test(source(file)) && source(file).length < 1500 }

for (const file of pageFiles) {
  const route = routeOf(file)
  if (route === '/login' || route === '/system-map' || isRedirect(file)) continue
  const label = pageLabelFor(route)
  const hit = sectionOf(route)
  const node = nodes.get(route) ?? {
    id: route, label: label ?? route, group: hit?.section.id ?? 'etc',
    status: hit?.item?.href === route ? (hit.item.soon ? 'soon' : hit.item.testing || hit.section.testing ? 'testing' : undefined) : undefined,
    files: new Set(),
  }
  if (soonPage(file)) node.status = 'soon'
  closure(file).forEach((f) => node.files.add(f))
  nodes.set(route, node)
}
// 모든 화면 위쪽에 늘 있는 것 (화면 주소가 없어서 따로 넣는다)
for (const [id, label, file] of [['bell', '알림 종', 'components/layout/notification-bell.tsx'], ['scan', '바코드 스캔 · 현장 작업', 'components/dashboard/barcode-scan.tsx']]) {
  if (fs.existsSync(path.join(ROOT, file))) nodes.set(id, { id, label, group: 'etc', files: closure(path.join(ROOT, file)) })
}

// 화면마다 읽고 쓰는 데이터
for (const node of nodes.values()) {
  const reads = new Set(), writes = new Set()
  const add = (a) => (a.mode === 'w' ? writes : reads).add(a.key)
  for (const f of node.files) {
    for (const call of apiCalls(f)) for (const meth of call.methods) for (const a of call.route.handlers[meth] ?? []) add(a)
    // 서버 컴포넌트 · 서버 액션처럼 화면 코드가 바로 부르는 서버 함수 (lib 파일은 부르는 쪽에서 따라간다)
    if (f.startsWith(path.join(ROOT, 'lib') + path.sep)) continue
    for (const imp of imports(f)) {
      if (imp.typeOnly || imp.reexport || imp.imported === '*' || imp.imported === 'default') continue
      if (!new RegExp(`(^|[^.\\w$])${imp.local.replace(/\$/g, '\\$')}\\s*(<[^()]*>)?\\s*\\(`).test(source(f))) continue
      const target = locate(imp.file, imp.imported)
      if (target) for (const a of resolved(accesses(target.file, target.name))) add(a)
    }
  }
  node.reads = reads; node.writes = writes
}

// 공통 데이터
const touch = new Map()
for (const n of nodes.values()) for (const k of new Set([...n.reads, ...n.writes])) touch.set(k, (touch.get(k) ?? 0) + 1)
const common = new Set([...touch].filter(([k, c]) => ALWAYS_COMMON.has(k) || c > nodes.size * COMMON_RATIO).map(([k]) => k))

// 연결
const edgeMap = new Map()
for (const a of nodes.values()) for (const b of nodes.values()) {
  if (a === b) continue
  const data = [...a.writes].filter((k) => !common.has(k) && b.reads.has(k))
  if (data.length) edgeMap.set(`${a.id}>${b.id}`, { from: a.id, to: b.id, data: data.sort() })
}

const groups = [...NAV.map((s) => ({ id: s.id, label: s.label })), { id: 'etc', label: '메뉴 밖 화면' }]
const order = new Map(hrefs.map((h, i) => [h.href, i]))
const out = {
  groups,
  nodes: [...nodes.values()]
    .sort((a, b) => groups.findIndex((g) => g.id === a.group) - groups.findIndex((g) => g.id === b.group) || (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.id.localeCompare(b.id))
    .map(({ id, label, group, status, reads, writes }) => ({ id, label, group, ...(status ? { status } : {}), reads: [...reads].sort(), writes: [...writes].sort() })),
  edges: [...edgeMap.values()].sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  common: [...common].sort(),
}
fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
console.log(`feature-map: 화면 ${out.nodes.length} · 연결 ${out.edges.length} · 공통 데이터 ${out.common.length}`)
