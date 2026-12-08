import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

test('email auth persists across restart, protects cookies and revokes signed-out sessions', async t => {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise(resolve => socket.close(resolve))
  const directory = await mkdtemp(join(tmpdir(), 'tripgenius-auth-'))
  const file = join(directory, 'auth.sqlite')
  const base = 'http://127.0.0.1:' + port
  let stop
  t.after(async () => { await stop?.(); await rm(directory, { recursive: true, force: true }) })
  async function start(secret) {
    const child = spawn(process.execPath, ['server/index.js'], {
      env: { ...process.env, NODE_ENV: 'test', PORT: String(port), HOST: '127.0.0.1', APP_URL: base, DATABASE_URL: '', DEMO_DB_PATH: file, JWT_SECRET: secret },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    let stderr = ''
    child.stderr.on('data', bytes => { stderr += bytes })
    const exited = once(child, 'exit')
    stop = async () => { child.kill(); await exited; stop = undefined }
    for (let i = 0; i < 80; i++) {
      if (await fetch(base + '/api/health').then(response => response.ok).catch(() => false)) return
      if (child.exitCode !== null) break
      await new Promise(resolve => setTimeout(resolve, 50))
    }
    assert.fail('Auth API did not start: ' + stderr)
  }
  async function request(path, { method = 'GET', body, cookie, origin = base } = {}) {
    const response = await fetch(base + '/api/auth/' + path, {
      method, headers: { Origin: origin, ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
      ...(body !== undefined && { body: JSON.stringify(body) })
    })
    const header = response.headers.get('set-cookie')
    return { status: response.status, body: await response.json(), header, cookie: header?.split(';')[0] }
  }
  await start('first-local-test-signing-secret-value')
  const password = 'test-password-for-auth'
  const credentials = { email: '  USER@example.test  ', password }
  const register = (origin, body = { ...credentials, name: '  Trip Traveler  ' }) => request('register', { method: 'POST', body, origin })
  assert.equal((await register('http://unrelated.example.test')).status, 403)
  assert.equal((await register(base, { ...credentials, name: 'Traveler', password: 'too short' })).status, 400)
  const account = await register(base)
  assert.equal(account.status, 201)
  assert.equal(account.body.email, 'user@example.test')
  assert.equal(account.body.name, 'Trip Traveler')
  assert.equal(account.body.password, undefined)
  assert.match(account.header, /HttpOnly/i)
  assert.match(account.header, /SameSite=Lax/i)
  assert.match(account.header, /Path=\//i)
  assert.equal((await register(base)).status, 409)

  const stored = new DatabaseSync(file)
  try {
    assert.notEqual(stored.prepare('SELECT password FROM users').get().password, password)
    assert.notEqual(stored.prepare('SELECT token_hash FROM sessions').get().token_hash, account.cookie.split('=')[1])
  } finally { stored.close() }

  await stop()
  await start('different-local-test-signing-secret-value')
  assert.equal((await request('me', { cookie: account.cookie })).body.id, account.body.id)
  assert.equal((await request('me')).status, 401)
  for (const body of [{ ...credentials, password: 'wrong' }, { ...credentials, email: 'unknown@example.test' }]) {
    assert.deepEqual((await request('login', { method: 'POST', body })).body, { error: 'Email or password is incorrect.' })
  }
  const other = await request('login', { method: 'POST', body: credentials })
  assert.equal(other.status, 200)
  assert.notEqual(other.cookie, account.cookie)
  assert.equal((await request('logout', { method: 'POST', body: {}, cookie: account.cookie, origin: 'http://unrelated.example.test' })).status, 403)
  assert.equal((await request('me', { cookie: account.cookie })).status, 200)
  assert.equal((await request('logout', { method: 'POST', body: {}, cookie: account.cookie })).status, 200)
  assert.equal((await request('me', { cookie: account.cookie })).status, 401)
  assert.equal((await request('me', { cookie: other.cookie })).status, 200)
  const expire = new DatabaseSync(file)
  try { expire.prepare('UPDATE sessions SET expires = ?').run('2000-01-01T00:00:00.000Z') } finally { expire.close() }
  assert.equal((await request('me', { cookie: other.cookie })).status, 401)
})
