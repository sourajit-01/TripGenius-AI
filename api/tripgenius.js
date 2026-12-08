import { app } from '../server/index.js'

export function prepareApiRequest(req, res, next) {
  const incoming = new URL(req.url || '/', 'http://tripgenius.local')
  const routed = incoming.searchParams.get('__tg_route')
  if (incoming.pathname === '/api/tripgenius' && routed) {
    if (!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?$/.test(routed)) {
      return res.status(400).json({ error: 'Invalid API path.' })
    }
    incoming.pathname = '/api/' + routed.replace(/\/$/, '')
    incoming.searchParams.delete('__tg_route')
    req.url = incoming.pathname + incoming.search
  }
  return next()
}

export default function handler(req, res) {
  // The Vite output and the Express function are served from the same origin.
  // Encode the path in the rewrite so method, cookies and query data all survive.
  try {
    return prepareApiRequest(req, res, () => app(req, res))
  } catch {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    return res.end(JSON.stringify({ error: 'Invalid API request.' }))
  }
}
