export const emptyTools = { bookings: [], people: [], expenses: [], backups: [] }
export const readTripTools = tools => ({ ...emptyTools, ...tools })
export const bookingTypes = ['Hotel', 'Flight', 'Train', 'Activity', 'Other']
export const maxExpenseMinor = 100000000
export const tripCurrency = trip => trip?.input?.currency || 'USD'
const formatter = currency => new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'code' })
const fractionDigits = currency => formatter(currency).resolvedOptions().maximumFractionDigits
export const formatMinor = (value, currency) => formatter(currency).format(value / 10 ** fractionDigits(currency))
export function parseMinor(value, currency) {
  const digits = fractionDigits(currency)
  const match = /^(\d{1,10})(?:\.(\d+))?$/.exec(String(value).trim())
  if (!match || (match[2]?.length || 0) > digits) return null
  const amount = Number(match[1]) * 10 ** digits + Number((match[2] || '').padEnd(digits, '0'))
  return Number.isSafeInteger(amount) && amount > 0 && amount <= maxExpenseMinor ? amount : null
}

// Every minor unit is assigned; any remainder goes to the first selected travelers
// in stable group order. The payer need not be part of the split.
export function settleExpenses(people, expenses) {
  const balances = new Map(people.map(p => [p.id, 0]))
  for (const expense of expenses) {
    const selected = new Set(expense.participants)
    const shares = people.filter(person => selected.has(person.id))
    if (!shares.length || !balances.has(expense.payer)) continue
    const base = Math.floor(expense.amountMinor / shares.length)
    const remainder = expense.amountMinor % shares.length
    balances.set(expense.payer, balances.get(expense.payer) + expense.amountMinor)
    shares.forEach((person, index) => balances.set(person.id, balances.get(person.id) - base - (index < remainder ? 1 : 0)))
  }
  const debts = [...balances].filter(([, n]) => n < 0).map(([id, n]) => [id, -n])
  const credits = [...balances].filter(([, n]) => n > 0)
  const transfers = []
  for (let i = 0, j = 0; i < debts.length && j < credits.length;) {
    const amountMinor = Math.min(debts[i][1], credits[j][1])
    transfers.push({ from: debts[i][0], to: credits[j][0], amountMinor })
    debts[i][1] -= amountMinor
    credits[j][1] -= amountMinor
    if (debts[i][1] === 0) i++
    if (credits[j][1] === 0) j++
  }
  return { balances, transfers }
}

export const getActiveBackup = (tools, day) => tools?.backups?.find(backup => backup.day === day && backup.active)
const safeFilename = name => String(name || '').normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70).toLowerCase() || 'trip'
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
const tag = (element, value) => `<${element}>${escapeHtml(value)}</${element}>`
export function makeOfflineItinerary(trip, { includeReferences = false } = {}) {
  const { input, itinerary } = trip
  const { bookings } = readTripTools(trip.tools)
  const days = itinerary.days.map((original, i) => {
    const active = getActiveBackup(trip.tools, i + 1)
    const item = active || original
    const date = new Date(Date.parse(input.start) + i * 86400000).toISOString().slice(0, 10)
    const place = original.city ? ` · ${original.city}` : ''
    const schedule = ['morning', 'afternoon', 'evening'].map(slot => `<li>${tag('strong', slot[0].toUpperCase() + slot.slice(1) + ': ')}${escapeHtml(item[slot])}</li>`).join('')
    const stops = !active && original.stops?.length ? '<h3>Places</h3><ul>' + original.stops.map(stop => tag('li', [stop.name, stop.address, stop.kind].filter(Boolean).join(' · '))).join('') + '</ul>' : ''
    const daily = bookings.filter(booking => booking.day === i + 1)
    const entries = daily.length ? `<h3>Bookings</h3><ul>${daily.map(booking => tag('li', [booking.type + ': ' + booking.name, booking.address, includeReferences && booking.reference ? 'Reference: ' + booking.reference : ''].filter(Boolean).join(' · '))).join('')}</ul>` : ''
    return `<section>${tag('h2', `Day ${i + 1} · ${date}${place}`)}${tag('h3', item.title + (active ? ' (backup plan)' : ''))}<ul>${schedule}</ul>${stops}${entries}</section>`
  }).join('')
  const description = [input.start, input.end].join(' to ') + ' · From ' + input.origin
  const privacy = includeReferences ? 'Includes private booking references. Keep this file private.' : 'Booking references, notes and expenses are omitted.'
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escapeHtml(input.destination)} · TripGenius offline itinerary</title><style>body{font:16px/1.55 system-ui,sans-serif;margin:0;background:#f5f5f5;color:#161616}main{max-width:780px;margin:auto;padding:24px}header,section{background:white;padding:20px;margin-bottom:16px;border:1px solid #ddd;border-radius:12px}h1,h2,h3{line-height:1.2}h1{margin-top:0}li,p{white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{background:white}section{break-inside:avoid}}</style></head><body><main><header><p>TripGenius · Offline itinerary</p>${tag('h1', input.destination)}${tag('p', description)}${tag('p', privacy)}</header>${days}</main></body></html>`
  return { filename: `${safeFilename(input.destination)}-itinerary.html`, html }
}
