import express from 'express'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import { SignJWT, jwtVerify } from 'jose'
import { createHash, randomUUID, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { z } from 'zod'
import * as oidc from 'openid-client'
import nodemailer from 'nodemailer'
import { connect } from './db.js'
import { aiConfigured, answer, generate, guidePlan, tripInput, tripPayload, upstream } from './planning.js'
import { destinations } from '../src/destinations.js'

const env = process.env
const hosted = env.VERCEL === '1'
const production = env.NODE_ENV === 'production' || hosted
const dev = process.argv.includes('--dev')
const port = Number(env.PORT || 4173)
const host = env.HOST || '127.0.0.1'
const origin = new URL(env.APP_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL : 'http://localhost:' + port)).origin
const stagingOrigin = hosted && env.VERCEL_URL ? new URL('https://' + env.VERCEL_URL).origin : null
const secure = origin.startsWith('https:')
if (production && (!secure || (env.JWT_SECRET?.length || 0) < 32)) throw new Error('Production requires an HTTPS APP_URL and a JWT_SECRET of at least 32 characters.')
const key = new TextEncoder().encode(env.JWT_SECRET || randomBytes(48).toString('hex'))
const app = express()
const db = await connect()
const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)
const mailer = env.SMTP_URL && env.MAIL_FROM ? nodemailer.createTransport(env.SMTP_URL) : null
const mapbox = /^pk\./.test(env.MAPBOX_TOKEN || '') ? env.MAPBOX_TOKEN : ''
const now = () => new Date().toISOString()
const cookie = { httpOnly: true, secure, sameSite: 'lax', path: '/' }
const sessionCookie = 'tg_session'
const sessionLifetime = 7 * 86400000
const email = z.string().trim().max(254).pipe(z.email({ error: 'Enter a valid email address.' })).transform(v => v.toLowerCase())
const personName = z.string().trim().min(2, 'Enter a name with at least 2 characters.').max(70)
const password = z.string().min(10, 'Use a password with at least 10 characters.').max(128)
const tripKey = z.uuid()
const places = new Set(destinations.map(d => d.id))
const bad = (status, message) => Object.assign(new Error(message), { status })
const cookieValue = (req, name) => req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(name + '='))?.slice(name.length + 1)
const parse = (schema, value) => { const result = schema.safeParse(value); if (!result.success) throw bad(400, result.error.issues[0].message); return result.data }
const person = row => ({ id: row.id, name: row.name, email: row.email, preferences: JSON.parse(row.preferences) })
const ipLimit = (max, minutes = 15) => rateLimit({ limit: max, windowMs: minutes * 60000, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Try again in a few minutes.' } })
const sign = (claims, audience, expires) => new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setAudience(audience).setIssuedAt().setExpirationTime(expires).sign(key)
const verify = async (token, audience) => token ? (await jwtVerify(token, key, { algorithms: ['HS256'], audience })).payload : null
const tokenDigest = token => createHash('sha256').update(token).digest('hex')
const requestSession = req => {
  const token = cookieValue(req, sessionCookie)
  return /^[a-f0-9]{64}$/.test(token || '') ? tokenDigest(token) : null
}
const issueSession = async (req, res, row) => {
  const token = randomBytes(32).toString('hex')
  const previous = requestSession(req)
  await db.all('DELETE FROM sessions WHERE expires <= ?', now())
  await db.all('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', tokenDigest(token), row.id, new Date(Date.now() + sessionLifetime).toISOString())
  if (previous) await db.all('DELETE FROM sessions WHERE token_hash = ?', previous)
  res.cookie(sessionCookie, token, { ...cookie, maxAge: sessionLifetime })
}
const derivePassword = promisify(scrypt)
const loginHash = async (value, salt = randomBytes(18).toString('hex')) => salt + ':' + (await derivePassword(value, salt, 64)).toString('hex')
const verifyPassword = async (value, hash) => {
  const valid = /^[a-f0-9]{36}:[a-f0-9]{128}$/.test(hash || '')
  const stored = valid ? hash : '0'.repeat(36) + ':' + '0'.repeat(128)
  return timingSafeEqual(Buffer.from(stored), Buffer.from(await loginHash(value, stored.split(':')[0]))) && valid
}
const requireUser = async (req, _res, next) => {
  const digest = requestSession(req)
  const [row] = digest ? await db.all('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?', digest, now()) : []
  if (!row) throw bad(401, 'Sign in to continue.')
  req.user = row
  next()
}

if (env.TRUST_PROXY) app.set('trust proxy', Number(env.TRUST_PROXY))
app.disable('x-powered-by')
app.use(helmet({
  strictTransportSecurity: production,
  contentSecurityPolicy: production ? { directives: {
    connectSrc: ["'self'", 'https://api.mapbox.com'],
    imgSrc: ["'self'", 'data:', 'https://tile.openstreetmap.org', 'https://api.mapbox.com', 'https://*.tiles.mapbox.com'],
    upgradeInsecureRequests: []
  } } : false
}))
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const allowed = production ? [origin, stagingOrigin] : [origin, 'http://127.0.0.1:' + port, 'http://localhost:' + port]
    if (req.headers.origin && !allowed.includes(req.headers.origin)) throw bad(403, 'This request must come from TripGenius.')
    if (req.method !== 'DELETE' && !req.is('application/json')) throw bad(415, 'Send JSON.')
  }
  next()
}, express.json({ limit: '150kb' }), ipLimit(360))

app.get('/api/health', async (_req, res) => { await db.all('SELECT 1 AS ok'); res.json({ ok: true }) })
app.get('/api/config', (_req, res) => res.json({ ai: aiConfigured(), google: googleEnabled, mapbox, email: Boolean(mailer) }))
app.post('/api/auth/register', ipLimit(10), async (req, res) => {
  const input = parse(z.object({ email, password, name: personName }), req.body)
  const [row] = await db.all('INSERT INTO users(id,email,name,password,created) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING *', randomUUID(), input.email, input.name, await loginHash(input.password), now())
  if (!row) throw bad(409, 'An account already uses this email.')
  await issueSession(req, res, row)
  res.status(201).json(person(row))
})
app.post('/api/auth/login', ipLimit(25), async (req, res) => {
  const input = parse(z.object({ email, password: z.string().min(1).max(128) }), req.body)
  const [row] = await db.all('SELECT * FROM users WHERE email = ?', input.email)
  if (!await verifyPassword(input.password, row?.password)) throw bad(401, 'Email or password is incorrect.')
  await issueSession(req, res, row)
  res.json(person(row))
})
app.post('/api/auth/logout', async (req, res) => {
  const digest = requestSession(req)
  if (digest) await db.all('DELETE FROM sessions WHERE token_hash = ?', digest)
  res.clearCookie(sessionCookie, cookie).json({ ok: true })
})
app.get('/api/auth/me', requireUser, (req, res) => res.json(person(req.user)))
app.patch('/api/auth/me', requireUser, async (req, res) => {
  const input = parse(z.object({ name: personName, style: z.string().trim().max(60), home: z.string().trim().max(100), emailNotifications: z.boolean() }), req.body)
  const { name, ...preferences } = input
  const [row] = await db.all('UPDATE users SET name=?, preferences=? WHERE id=? RETURNING *', name, JSON.stringify(preferences), req.user.id)
  res.json(person(row))
})

let discovery
const getGoogle = () => {
  if (!googleEnabled) throw bad(503, 'Google sign-in is unavailable.')
  discovery ||= oidc.discovery(new URL('https://accounts.google.com'), env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET).catch(error => { discovery = null; throw error })
  return discovery
}
app.get('/api/auth/google', ipLimit(15), async (req, res) => {
  const config = await getGoogle()
  const verifier = oidc.randomPKCECodeVerifier()
  const state = oidc.randomState()
  const nonce = oidc.randomNonce()
  const invite = typeof req.query.invite === 'string' && req.query.invite.length <= 2000 ? req.query.invite : undefined
  const challenge = await oidc.calculatePKCECodeChallenge(verifier)
  res.cookie('tg_oauth', await sign({ verifier, state, nonce, invite }, 'google', '10m'), { ...cookie, maxAge: 600000 })
  res.redirect(oidc.buildAuthorizationUrl(config, { redirect_uri: origin + '/api/auth/google/callback', scope: 'openid email profile', code_challenge: challenge, code_challenge_method: 'S256', state, nonce }).href)
})
app.get('/api/auth/google/callback', ipLimit(15), async (req, res) => {
  res.clearCookie('tg_oauth', cookie)
  try {
    const oauth = await verify(cookieValue(req, 'tg_oauth'), 'google')
    if (!oauth) throw bad(400, 'Google session expired.')
    const config = await getGoogle()
    const tokens = await oidc.authorizationCodeGrant(config, new URL(req.originalUrl, origin), { pkceCodeVerifier: oauth.verifier, expectedState: oauth.state, expectedNonce: oauth.nonce, idTokenExpected: true })
    const info = tokens.claims()
    if (info?.email_verified !== true) throw bad(400, 'Google email must be verified.')
    const [existing] = await db.all('SELECT * FROM users WHERE google_sub=?', info.sub)
    const [created] = existing ? [existing] : await db.all('INSERT INTO users(id,email,name,google_sub,created) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING *', randomUUID(), parse(email, info.email), String(info.name || info.email).slice(0, 70), info.sub, now())
    if (!created) return res.redirect('/?auth=existing')
    await issueSession(req, res, created)
    res.redirect((oauth.invite ? '/?invite=' + encodeURIComponent(oauth.invite) : '/') + '#trips')
  } catch {
    res.redirect('/?auth=google-error')
  }
})

app.post('/api/plan', ipLimit(18), async (req, res) => {
  const input = parse(tripInput, req.body)
  const min = new Date(Date.now() - 12 * 3600000).toISOString().slice(0, 10)
  if (input.start < min) throw bad(400, 'Choose a start date today or later.')
  try { res.json(await generate(input)) } catch (error) {
    console.error('Itinerary provider:', error.name)
    res.json({ ...guidePlan(input), notice: 'Gemini is temporarily unavailable. Here is a destination-guide itinerary.' })
  }
})
const message = z.object({ role: z.enum(['assistant', 'user']), text: z.string().trim().min(1).max(4500) })
app.post('/api/chat', ipLimit(35), async (req, res) => {
  const input = parse(z.object({ messages: z.array(message).min(1).max(16), trip: z.object({ input: tripInput, days: z.array(z.string().max(100)).max(14) }).optional() }), req.body)
  if (input.messages.at(-1).role !== 'user') throw bad(400, 'Enter a travel question.')
  try { res.json(await answer(input.messages, input.trip)) } catch { throw bad(502, 'The travel assistant is temporarily unavailable. Please retry.') }
})

const encodeTrip = row => ({ id: row.id, owner: row.owner, rev: row.rev, updated: row.updated, ...JSON.parse(row.data) })
const owned = async (id, user) => {
  const [row] = await db.all('SELECT * FROM trips WHERE id=? AND owner=?', parse(tripKey, id), user.id)
  if (!row) throw bad(404, 'Trip not found.')
  return row
}
const tripList = 'SELECT t.* FROM trips t WHERE (t.owner=? OR EXISTS(SELECT 1 FROM collaborators c WHERE c.trip=t.id AND c.user_id=?))'
app.get('/api/trips', requireUser, async (req, res) => res.json((await db.all(tripList + ' ORDER BY t.updated DESC', req.user.id, req.user.id)).map(encodeTrip)))
app.get('/api/trips/:id', requireUser, async (req, res) => {
  const [row] = await db.all(tripList + ' AND t.id=?', req.user.id, req.user.id, parse(tripKey, req.params.id))
  if (!row) throw bad(404, 'Trip not found.')
  res.json(encodeTrip(row))
})
app.post('/api/trips', requireUser, async (req, res) => {
  const input = parse(tripPayload, req.body)
  const [row] = await db.all('INSERT INTO trips(id,owner,data,updated) VALUES(?,?,?,?) RETURNING *', randomUUID(), req.user.id, JSON.stringify(input), now())
  res.status(201).json(encodeTrip(row))
})
app.patch('/api/trips/:id', requireUser, async (req, res) => {
  const { rev, trip } = parse(z.object({ rev: z.number().int().positive(), trip: tripPayload }), req.body)
  const id = parse(tripKey, req.params.id)
  const [row] = await db.all('UPDATE trips SET data=?,updated=?,rev=rev+1 WHERE id=? AND rev=? AND (owner=? OR EXISTS(SELECT 1 FROM collaborators c WHERE c.trip=trips.id AND c.user_id=?)) RETURNING *', JSON.stringify(trip), now(), id, rev, req.user.id, req.user.id)
  if (!row) throw bad(409, 'Your saved trip has changed or is no longer accessible. Reopen it before saving.')
  res.json(encodeTrip(row))
})
app.delete('/api/trips/:id', requireUser, async (req, res) => {
  const row = await owned(req.params.id, req.user)
  await db.all('DELETE FROM trips WHERE id=? AND owner=? RETURNING id', row.id, req.user.id)
  res.json({ ok: true })
})
app.post('/api/trips/:id/share', requireUser, async (req, res) => {
  const row = await owned(req.params.id, req.user)
  const [updated] = await db.all('UPDATE trips SET share=COALESCE(share,?) WHERE id=? RETURNING share', randomBytes(24).toString('hex'), row.id)
  res.json({ url: origin + '/?trip=' + updated.share })
})
app.delete('/api/trips/:id/share', requireUser, async (req, res) => {
  const row = await owned(req.params.id, req.user)
  await db.all('UPDATE trips SET share=NULL WHERE id=? RETURNING id', row.id)
  res.json({ ok: true })
})
app.get('/api/shared/:token', async (req, res) => {
  const token = parse(z.string().regex(/^[a-f0-9]{48}$/), req.params.token)
  const [row] = await db.all('SELECT * FROM trips WHERE share=?', token)
  if (!row) throw bad(404, 'This trip link is unavailable.')
  const { input, itinerary } = JSON.parse(row.data)
  res.json({ input, itinerary, readOnly: true })
})
app.get('/api/trips/:id/collaborators', requireUser, async (req, res) => {
  const row = await owned(req.params.id, req.user)
  const members = await db.all('SELECT email,user_id FROM collaborators WHERE trip=? ORDER BY email', row.id)
  res.json(members.map(member => ({ key: member.email, email: member.email, pending: !member.user_id })))
})
app.post('/api/trips/:id/collaborators', requireUser, ipLimit(15), async (req, res) => {
  const row = await owned(req.params.id, req.user)
  const { email: recipient } = parse(z.object({ email }), req.body)
  if (recipient === req.user.email) throw bad(400, 'You already own this trip.')
  const [account] = await db.all('SELECT id,google_sub,preferences FROM users WHERE email=?', recipient)
  const verifiedId = account?.google_sub ? account.id : null
  const deliver = mailer && (!account || JSON.parse(account.preferences).emailNotifications !== false)

  const [invite] = await db.all('INSERT INTO collaborators(trip,email,user_id,invite) VALUES(?,?,?,?) ON CONFLICT(trip,email) DO UPDATE SET email=excluded.email,user_id=COALESCE(collaborators.user_id,excluded.user_id) RETURNING invite,user_id', row.id, recipient, verifiedId, randomUUID())
  let emailed = false
  const token = await sign({ trip: row.id, email: recipient, invite: invite.invite }, 'invite', '3d')
  const inviteUrl = origin + '/?invite=' + encodeURIComponent(token)
  if (deliver) {
    try {
      await mailer.sendMail({ from: env.MAIL_FROM, to: recipient, subject: 'TripGenius AI trip invitation', text: req.user.name + ' invited you to plan a trip together. Open this link, then sign in with the invited email address: ' + inviteUrl })
      emailed = true
    } catch { console.error('Unable to deliver trip invitation.') }
  }
  res.json({ emailed, inviteUrl: invite.user_id ? null : inviteUrl })
})
app.post('/api/invites', requireUser, async (req,res) => {
  let claim
  try { claim = await verify(parse(z.object({ token: z.string().max(2000) }), req.body).token, 'invite') } catch { throw bad(400, 'This invitation has expired.') }
  if (claim?.email !== req.user.email) throw bad(403, 'Sign in with the email address that received the invitation.')
  const [accepted] = await db.all('UPDATE collaborators SET user_id=? WHERE trip=? AND email=? AND invite=? AND user_id IS NULL RETURNING trip', req.user.id, claim.trip, claim.email, claim.invite)
  if (!accepted) throw bad(404, 'This invitation has already been used or was revoked.')
  res.json({ id: accepted.trip })
})
app.delete('/api/trips/:id/collaborators', requireUser, async (req, res) => {
  const row = await owned(req.params.id, req.user)
  const recipient = parse(email, req.query.key)
  await db.all('DELETE FROM collaborators WHERE trip=? AND email=? RETURNING email', row.id, recipient)
  res.json({ ok: true })
})

app.get('/api/wishlist', requireUser, async (req,res) => res.json((await db.all('SELECT destination FROM wishlist WHERE owner=?', req.user.id)).map(r => r.destination)))
app.put('/api/wishlist/:id', requireUser, async (req,res) => {
  if (!places.has(req.params.id)) throw bad(404, 'Destination not found.')
  const { saved } = parse(z.object({ saved: z.boolean() }), req.body)
  if (saved) await db.all('INSERT INTO wishlist(owner,destination) VALUES(?,?) ON CONFLICT DO NOTHING RETURNING destination', req.user.id, req.params.id)
  else await db.all('DELETE FROM wishlist WHERE owner=? AND destination=? RETURNING destination', req.user.id, req.params.id)
  res.json({ saved })
})
app.get('/api/reviews/:id', async (req,res) => {
  if (!places.has(req.params.id)) throw bad(404, 'Destination not found.')
  res.json(await db.all('SELECT r.rating,r.body,r.updated,u.name FROM reviews r JOIN users u ON r.owner=u.id WHERE r.destination=? ORDER BY r.updated DESC LIMIT 30', req.params.id))
})
app.put('/api/reviews/:id', requireUser, ipLimit(30), async (req,res) => {
  if (!places.has(req.params.id)) throw bad(404, 'Destination not found.')
  const { rating, body } = parse(z.object({ rating: z.number().int().min(1).max(5), body: z.string().trim().min(8).max(1800) }), req.body)
  await db.all('INSERT INTO reviews(owner,destination,rating,body,updated) VALUES(?,?,?,?,?) ON CONFLICT(owner,destination) DO UPDATE SET rating=excluded.rating,body=excluded.body,updated=excluded.updated RETURNING destination', req.user.id, req.params.id, rating, body, now())
  res.json({ ok: true })
})

const coordinates = z.object({ lat: z.coerce.number().min(-90).max(90), lon: z.coerce.number().min(-180).max(180) })
app.get('/api/weather', ipLimit(70), async (req,res) => {
  const { lat, lon } = parse(coordinates, req.query)
  try {
    const query = new URLSearchParams({ latitude: lat, longitude: lon, current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m', daily: 'temperature_2m_max,temperature_2m_min,weather_code', timezone: 'auto', forecast_days: 4 })
    res.json(await upstream((env.WEATHER_API_URL || 'https://api.open-meteo.com/v1/forecast') + '?' + query))
  } catch { throw bad(502, 'Live weather is unavailable right now.') }
})
app.get('/api/exchange', ipLimit(70), async (req,res) => {
  const code = z.string().regex(/^[A-Z]{3}$/)
  const { from, to } = parse(z.object({ from: code, to: code }), req.query)
  if (from === to) return res.json({ rate: 1, date: null, base: from, quote: to })
  try {
    const quote = await upstream('https://api.frankfurter.dev/v2/rate/' + from + '/' + to)
    res.json(quote)
  } catch { throw bad(502, 'The current reference exchange rate is unavailable.') }
})
app.post('/api/route', ipLimit(60), async (req,res) => {
  if (!mapbox) throw bad(503, 'Mapbox route timing is unavailable. Open walking directions in Google Maps.')
  const { stops, mode } = parse(z.object({ stops: z.array(z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) })).min(2).max(25), mode: z.enum(['walking', 'driving', 'cycling']) }), req.body)
  try {
    const path = stops.map(p => p.lon + ',' + p.lat).join(';')
    const result = await upstream('https://api.mapbox.com/directions/v5/mapbox/' + mode + '/' + path + '?geometries=geojson&overview=full&access_token=' + encodeURIComponent(mapbox))
    if (!result.routes?.[0]) throw Error('No route')
    const { distance, duration, geometry } = result.routes[0]
    res.json({ distance, duration, geometry })
  } catch { throw bad(502, 'A route was unavailable for those stops.') }
})

app.use('/api', (_req, res) => res.status(404).json({ error: 'Endpoint not found.' }))
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' })
  app.use(vite.middlewares)
} else if (!hosted) {
  const dir = fileURLToPath(new URL('../dist/', import.meta.url))
  app.use(express.static(dir))
  app.get('/{*rest}', (_req, res) => res.sendFile('index.html', { root: dir }))
}
app.use((error, _req, res, next) => {
  if (res.headersSent) return next(error)
  const status = error.status && error.status >= 400 && error.status < 600 ? error.status : 500
  if (status === 500) console.error(error.name, error.code)
  res.status(status).json({ error: status === 500 ? 'Something went wrong. Please try again.' : error.message })
})
if (!hosted) app.listen(port, host, () => console.log('TripGenius AI is ready at http://' + (host === '0.0.0.0' ? 'localhost' : host) + ':' + port))

export { app }

