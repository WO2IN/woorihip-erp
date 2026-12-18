import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { User, UserRole } from './types'
import { ensureSetup, query } from './db'

const SESSION_SECRET_FILE = path.join(process.cwd(), 'data', '.session-secret')

export const SESSION_COOKIE = 'wms_session'
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  maxAge: SESSION_MAX_AGE,
}

/**
 * HTTPS 로 들어온 요청이면 세션 쿠키에 secure 를 붙인다 (HTTPS 가 아닌 사내 주소에서 쓰면 쿠키가 저장되지 않아 로그인이 안 되므로, 요청 방식에 맞춘다).
 * 프록시 뒤에서는 x-forwarded-proto 를 본다.
 */
export function sessionCookieFor(request: Request) {
  const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || new URL(request.url).protocol.replace(':', '')
  return { ...sessionCookieOptions, secure: proto === 'https' }
}

// ─── User storage ────────────────────────────────────────────────────────────

interface UserRow {
  id: string
  username: string
  display_name: string
  password_hash: string
  role: UserRole
  floor: number | null
  status: 'pending' | null
  nav_order: string | null
  has_signature: boolean
  last_seen_at: Date | null
  job_title: string | null
  department: string | null
  is_system: boolean | null
  created_at: Date
}

/** 품질관리부가 아닌 부서는 작업 화면을 쓴다. 관리자와 부서 미지정 계정은 제외. */
function isWorkerDepartment(role: UserRole, department: string | null) {
  return role !== 'admin' && role !== 'guest' && Boolean(department) && department !== '품질관리부'
}

function fromRow(row: UserRow): User {
  const navOrder = parseNavOrder(row.nav_order)
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    role: row.role,
    ...(row.job_title?.trim() ? { jobTitle: row.job_title.trim() } : {}),
    ...(isWorkerDepartment(row.role, row.department) ? { duty: 'worker' as const } : {}),
    ...(row.department ? { department: row.department } : {}),
    ...(row.is_system && row.role === 'admin' ? { isSystem: true } : {}),
    ...(row.floor ? { floor: row.floor as 1 | 2 | 3 } : {}),
    ...(row.status ? { status: row.status } : {}),
    ...(navOrder ? { navOrder } : {}),
    hasSignature: Boolean(row.has_signature),
    ...(row.last_seen_at ? { lastSeenAt: row.last_seen_at.toISOString() } : {}),
    createdAt: row.created_at.toISOString(),
  }
}

function parseNavOrder(value: string | null): string[] | undefined {
  if (!value) return undefined
  try {
    const parsed = JSON.parse(value)
    if (!Array.isArray(parsed)) return undefined
    const order = parsed.filter((id): id is string => typeof id === 'string')
    return order.length ? order : undefined
  } catch {
    return undefined
  }
}

async function usersReady() {
  await ensureSetup('users', async (client) => {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id            text PRIMARY KEY,
        username      text NOT NULL,
        display_name  text NOT NULL,
        password_hash text NOT NULL,
        role          text NOT NULL CHECK (role IN ('guest', 'viewer', 'editor', 'admin')),
        floor         smallint CHECK (floor IN (1, 2, 3)),
        status        text CHECK (status IN ('pending')),
        created_at    timestamptz NOT NULL DEFAULT now()
      )
    `)
    await client.query('CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower ON users (lower(username))')
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS nav_order text')
  })
  await ensureSetup('users-nav-order', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS nav_order text')
  })
  await ensureSetup('users-signature', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS signature bytea')
  })
  await ensureSetup('users-last-seen', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz')
  })
  await ensureSetup('users-job-title', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title text')
  })
  await ensureSetup('users-system', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system boolean')
  })
  await ensureSetup('users-role-guest', async (client) => {
    await client.query('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check')
    await client.query("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('guest', 'viewer', 'editor', 'admin'))")
  })
  await ensureSetup('users-department', async (client) => {
    await client.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS department text')
  })
}

const USER_COLUMNS =
  'id, username, display_name, password_hash, role, floor, status, nav_order, (signature IS NOT NULL) AS has_signature, last_seen_at, job_title, department, is_system, created_at'

const lastSeenTouchAt = new Map<string, number>()
const LAST_SEEN_TOUCH_INTERVAL_MS = 60_000

/** 로그인·API 요청마다 호출. DB 부하를 줄이기 위해 사용자당 1분에 한 번만 갱신 */
export async function touchUserLastSeen(id: string, options?: { force?: boolean }) {
  const now = Date.now()
  if (!options?.force) {
    const prev = lastSeenTouchAt.get(id) ?? 0
    if (now - prev < LAST_SEEN_TOUCH_INTERVAL_MS) return
  }
  lastSeenTouchAt.set(id, now)
  await usersReady()
  await query('UPDATE users SET last_seen_at = now() WHERE id = $1', [id])
}

export async function listUsers(): Promise<User[]> {
  await usersReady()
  const rows = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users ORDER BY created_at`)
  return rows.map(fromRow)
}

export async function findUserById(id: string): Promise<User | null> {
  await usersReady()
  const [row] = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])
  return row ? fromRow(row) : null
}

async function findUserByUsername(username: string): Promise<User | null> {
  await usersReady()
  const [row] = await query<UserRow>(`SELECT ${USER_COLUMNS} FROM users WHERE username = $1`, [username])
  return row ? fromRow(row) : null
}

export async function isUsernameTaken(username: string) {
  await usersReady()
  const rows = await query('SELECT 1 FROM users WHERE lower(username) = lower($1)', [username])
  return rows.length > 0
}

/** 아이디가 이미 있으면 false. */
export async function insertUser(user: User): Promise<boolean> {
  await usersReady()
  const rows = await query(
    `INSERT INTO users (id, username, display_name, password_hash, role, floor, status, job_title, department, is_system, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [
      user.id,
      user.username,
      user.displayName,
      user.passwordHash,
      user.role,
      user.floor ?? null,
      user.status ?? null,
      user.jobTitle?.trim() || null,
      user.department?.trim() || null,
      user.isSystem ?? false,
      user.createdAt,
    ],
  )
  return rows.length > 0
}

export interface UserPatch {
  displayName?: string
  role?: UserRole
  floor?: 1 | 2 | 3 | null
  passwordHash?: string
  status?: 'pending' | null
  navOrder?: string[] | null
  jobTitle?: string | null
  department?: string | null
  isSystem?: boolean
}

const PATCH_COLUMNS: Record<keyof UserPatch, string> = {
  displayName: 'display_name',
  role: 'role',
  floor: 'floor',
  passwordHash: 'password_hash',
  status: 'status',
  navOrder: 'nav_order',
  jobTitle: 'job_title',
  department: 'department',
  isSystem: 'is_system',
}

export async function updateUser(id: string, patch: UserPatch): Promise<User | null> {
  await usersReady()
  sessionUserCache.delete(id)
  const entries = (Object.keys(PATCH_COLUMNS) as (keyof UserPatch)[]).filter((key) => patch[key] !== undefined)
  if (entries.length === 0) return findUserById(id)
  const sets = entries.map((key, index) => `${PATCH_COLUMNS[key]} = $${index + 2}`)
  const values = entries.map((key) => {
    if (key === 'navOrder') return patch.navOrder?.length ? JSON.stringify(patch.navOrder) : null
    if (key === 'jobTitle') {
      const raw = patch.jobTitle
      if (raw === null || raw === undefined) return null
      const trimmed = String(raw).trim()
      return trimmed || null
    }
    return patch[key]
  })
  const [row] = await query<UserRow>(
    `UPDATE users SET ${sets.join(', ')} WHERE id = $1 RETURNING ${USER_COLUMNS}`,
    [id, ...values],
  )
  return row ? fromRow(row) : null
}

export async function deleteUser(id: string) {
  await usersReady()
  sessionUserCache.delete(id)
  await query('DELETE FROM users WHERE id = $1', [id])
}

/** 문서 승인란에 찍는 승인자(표시 이름으로 찾는다)의 서명 id. 계정이 없으면 null. */
export async function findSignerIdByName(displayName: string): Promise<string | null> {
  await usersReady()
  const [row] = await query<{ id: string }>('SELECT id FROM users WHERE display_name = $1 AND signature IS NOT NULL ORDER BY created_at LIMIT 1', [displayName])
  return row?.id ?? null
}

export async function readUserSignature(id: string) {
  await usersReady()
  const [row] = await query<{ signature: Buffer | null }>('SELECT signature FROM users WHERE id = $1', [id])
  if (!row?.signature) return null
  return Buffer.isBuffer(row.signature) ? row.signature : Buffer.from(row.signature)
}

export async function writeUserSignature(id: string, signature: Buffer | null) {
  await usersReady()
  const rows = await query('UPDATE users SET signature = $2 WHERE id = $1 RETURNING id', [id, signature])
  return rows.length > 0
}

export function toPublicUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    floor: user.floor,
    navOrder: user.navOrder ?? null,
    hasSignature: Boolean(user.hasSignature),
    ...(user.jobTitle ? { jobTitle: user.jobTitle } : {}),
    ...(user.duty ? { duty: user.duty } : {}),
    ...(user.isSystem ? { isSystem: true } : {}),
    ...(user.department ? { department: user.department } : {}),
  }
}

// ─── Password hashing ────────────────────────────────────────────────────────

const scrypt = promisify(crypto.scrypt) as (password: string, salt: Buffer, keylen: number) => Promise<Buffer>
const SCRYPT_PREFIX = 'scrypt$'

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16)
  const key = await scrypt(password, salt, 64)
  return `${SCRYPT_PREFIX}${salt.toString('base64')}$${key.toString('base64')}`
}

function safeEqual(a: Buffer, b: Buffer) {
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (!stored.startsWith(SCRYPT_PREFIX)) return false
  const [saltB64, keyB64] = stored.slice(SCRYPT_PREFIX.length).split('$')
  if (!saltB64 || !keyB64) return false
  const expected = Buffer.from(keyB64, 'base64')
  const actual = await scrypt(password, Buffer.from(saltB64, 'base64'), expected.length)
  return safeEqual(actual, expected)
}

// ─── Authenticate ────────────────────────────────────────────────────────────

export async function authenticate(
  username: string,
  password: string
): Promise<User | null> {
  const user = await findUserByUsername(username)
  if (!user) return null

  if (!(await verifyPassword(password, user.passwordHash))) return null

  if (!user.passwordHash.startsWith(SCRYPT_PREFIX)) {
    return (await updateUser(user.id, { passwordHash: await hashPassword(password) })) ?? user
  }

  return user
}

// ─── Session token ───────────────────────────────────────────────────────────

let sessionSecret: string | null = null

function getSessionSecret() {
  if (sessionSecret) return sessionSecret
  if (process.env.SESSION_SECRET) return (sessionSecret = process.env.SESSION_SECRET)
  if (!fs.existsSync(SESSION_SECRET_FILE)) {
    fs.mkdirSync(path.dirname(SESSION_SECRET_FILE), { recursive: true })
    try {
      fs.writeFileSync(SESSION_SECRET_FILE, crypto.randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 })
    } catch (error: any) {
      if (error?.code !== 'EEXIST') throw error
    }
  }
  sessionSecret = fs.readFileSync(SESSION_SECRET_FILE, 'utf-8').trim()
  return sessionSecret
}

// 비밀번호가 바뀌면 기존 토큰이 모두 무효가 되도록 서명에 passwordHash를 포함한다.
function signSession(payload: string, passwordHash: string) {
  return crypto.createHmac('sha256', getSessionSecret()).update(`${payload}.${passwordHash}`).digest('base64url')
}

export function createSessionToken(user: User) {
  const payload = `${user.id}.${Date.now() + SESSION_MAX_AGE * 1000}`
  return `${payload}.${signSession(payload, user.passwordHash)}`
}

// 요청마다 proxy 와 API 핸들러가 각각 사용자를 DB 에서 읽던 것을 줄이는 짧은 캐시.
// 이 프로세스에서 사용자를 고치거나 지우면 바로 비우고, 다른 프로세스에서 바뀐 경우에만 최대 TTL 만큼 늦게 반영된다.
const SESSION_USER_TTL_MS = 10_000
const globalForSessionUsers = globalThis as unknown as { sessionUserCache?: Map<string, { user: User | null; at: number }> }
const sessionUserCache = (globalForSessionUsers.sessionUserCache ??= new Map())

async function findSessionUser(id: string): Promise<User | null> {
  const hit = sessionUserCache.get(id)
  if (hit && Date.now() - hit.at < SESSION_USER_TTL_MS) return hit.user
  const user = await findUserById(id)
  sessionUserCache.set(id, { user, at: Date.now() })
  return user
}

export async function verifySessionToken(token: string | null | undefined): Promise<User | null> {
  if (!token) return null
  const [id, expires, signature, ...rest] = token.split('.')
  if (!id || !expires || !signature || rest.length) return null
  if (!(Number(expires) > Date.now())) return null

  const user = await findSessionUser(id)
  if (!user || user.status === 'pending') return null

  const expected = signSession(`${id}.${expires}`, user.passwordHash)
  return safeEqual(Buffer.from(signature), Buffer.from(expected)) ? user : null
}

function readCookie(cookieHeader: string | null, name: string) {
  if (!cookieHeader) return null
  for (const part of cookieHeader.split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return decodeURIComponent(value.join('='))
  }
  return null
}

// ─── Permission helpers ──────────────────────────────────────────────────────

const ROLE_LEVEL: Record<UserRole, number> = {
  guest: 0,
  viewer: 1,
  editor: 2,
  admin: 3,
}

export function hasPermission(userRole: UserRole, required: UserRole): boolean {
  return ROLE_LEVEL[userRole] >= ROLE_LEVEL[required]
}

/** 작업자(품질관리부 외 부서)는 입고·바코드를 고치거나 지울 수 없다. 작업 시작·완료는 된다. */
export function isWorkerUser(user: { duty?: 'worker' } | null | undefined) {
  return user?.duty === 'worker'
}

export function canEdit(role: UserRole): boolean {
  return hasPermission(role, 'editor')
}

export function canManageUsers(role: UserRole): boolean {
  return hasPermission(role, 'admin')
}

/** 부적합·4M·KPI·고객심사 등 품질 기록의 등록·수정·삭제 */
export function canManageQualityRecords(role: UserRole): boolean {
  return canManageUsers(role)
}

// ─── Request user ────────────────────────────────────────────────────────────

export async function getUserFromHeaders(headers: Headers): Promise<{
  id: string
  username: string
  displayName: string
  role: UserRole
  floor?: 1 | 2 | 3
  jobTitle?: string
  duty?: 'worker'
  isSystem?: boolean
  department?: string
} | null> {
  const user = await verifySessionToken(readCookie(headers.get('cookie'), SESSION_COOKIE))
  if (!user) return null
  void touchUserLastSeen(user.id)
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    floor: user.floor,
    ...(user.jobTitle ? { jobTitle: user.jobTitle } : {}),
    ...(user.duty ? { duty: user.duty } : {}),
    ...(user.isSystem ? { isSystem: true } : {}),
    ...(user.department ? { department: user.department } : {}),
  }
}
