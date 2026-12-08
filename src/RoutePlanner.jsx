import { useEffect, useRef } from 'react'
import { ExternalLink, Plus, TrainFront, X } from 'lucide-react'
import { bookingLink, dateLabel, dayCount, today, usd } from './destinations.js'
import { comparisonMetrics } from './routeMetrics.js'
import { Field } from './ui.jsx'

const nightsOf = stops => stops.reduce((n, s) => n + Number(s.nights), 0)
const depart = (start, nights) => new Date(Date.parse(start) + nights * 86400000).toISOString().slice(0,10)
const optionalEstimate = raw => {
  const result = {}
  for (const [key, max] of [['hours',72], ['cost',50000]]) {
    if (raw?.[key] === undefined || raw[key] === '') continue
    const value = Number(raw[key])
    if (!Number.isFinite(value) || value < 0 || value > max) throw new Error('Enter travel hours between 0 and 72 and fares between $0 and $50,000.')
    result[key] = value
  }
  return result
}
export function toTripInput(form) {
  const { origin, destination, start, travelers, budget, style, activities } = form
  const input = { origin: origin.trim(), destination: destination.trim(), start, end: form.end, travelers: Number(travelers), budget: Number(budget), style, activities }
  if (!input.origin || !start || start < today()) throw new Error('Enter a starting location and choose a start date today or later.')
  if (!Number.isInteger(input.travelers) || input.travelers < 1 || input.travelers > 30 || !Number.isFinite(input.budget) || input.budget < 1 || input.budget > 1000000) throw new Error('Enter 1–30 travelers and a budget of $1–$1,000,000.')
  if (form.multi) {
    const stops = form.stops.map(({ city, nights, transfer }) => ({ city: city.trim(), nights: Number(nights), transfer: optionalEstimate(transfer) }))
    if (stops.some(s => !s.city || !Number.isInteger(s.nights) || s.nights < 1 || s.nights > 12)) throw new Error('Enter each city and give it 1–12 nights.')
    if (stops.some((s, i) => i > 0 && s.city.toLowerCase() === stops[i - 1].city.toLowerCase())) throw new Error('Combine consecutive stays in the same city.')
    const nights = nightsOf(stops)
    if (nights > 13) throw new Error('A route can span up to 13 nights.')
    return { ...input, destination: stops.map(s => s.city).join(' → '), end: depart(start, nights), stops }
  }
  if (!input.destination || !input.end || !(dayCount(start, input.end) >= 1 && dayCount(start, input.end) <= 14))
    throw new Error('Enter a destination and dates spanning 1–14 days.')
  const arrival = optionalEstimate(form.arrival)
  return { ...input, ...(Object.keys(arrival).length ? { arrival } : {}) }
}

function EstimateFields({ estimate, update, busy }) {
  return <div className="field-grid">
    <Field label="Estimated hours"><input disabled={busy} type="number" min="0" max="72" step="any" value={estimate?.hours ?? ''} placeholder="Unknown" onChange={e => update('hours', e.target.value)}/></Field>
    <Field label="Group fare (USD)"><input disabled={busy} type="number" min="0" max="50000" step="0.01" value={estimate?.cost ?? ''} placeholder="Unknown" onChange={e => update('cost', e.target.value)}/></Field>
  </div>
}
export function RouteFields({ form, setForm, busy }) {
  if (!form.multi) return <details className="route-details"><summary>Arrival estimate (optional)</summary>
    <p className="subtle">Enter the journey from your starting location for the whole group. Return or onward travel is not included.</p>
    <EstimateFields estimate={form.arrival} update={(key, value) => setForm(f => ({ ...f, arrival: { ...f.arrival, [key]: value } }))} busy={busy}/>
  </details>
  const stops = form.stops
  const total = nightsOf(stops)
  const change = (i, update) => setForm(f => ({ ...f, stops: f.stops.map((s, j) => j === i ? update(s) : s) }))
  return <section className="route-fields">
    <h3>Route and overnight stays</h3>
    <p className="subtle">Add cities in travel order. The first leg starts at your origin. Estimates are optional and refer to the whole group.</p>
    {stops.map((s,i) => <fieldset key={i} className="route-stop">
      <legend>Stop {i+1}</legend>
      {stops.length > 2 && <button disabled={busy} type="button" className="icon-button route-remove" aria-label={'Remove stop ' + (i+1)} onClick={() => setForm(f => ({ ...f, stops: f.stops.filter((_, j) => j !== i).map((stop, j) => j === i ? { ...stop, transfer: {} } : stop) }))}><X size={16}/></button>}
      <div className="field-grid">
        <Field label="City"><input required maxLength={120} list="planner-places" placeholder={i ? 'e.g. Osaka' : 'e.g. Kyoto'} disabled={busy} value={s.city} onChange={e => change(i, old => ({ ...old, city: e.target.value }))}/></Field>
        <Field label="Nights"><input required type="number" min="1" max="12" disabled={busy} value={s.nights} onChange={e => change(i, old => ({ ...old, nights: e.target.value }))}/></Field>
      </div>
      <p className="route-leg-label"><TrainFront size={15}/> From {i ? stops[i-1].city || 'previous city' : form.origin || 'starting location'}</p>
      <EstimateFields estimate={s.transfer} update={(key,value) => change(i, old => ({ ...old, transfer: { ...old.transfer, [key]: value } }))} busy={busy}/>
    </fieldset>)}
    <div className="route-toolbar">
      <button disabled={busy || stops.length >= 6} type="button" className="button secondary" onClick={() => setForm(f => ({ ...f, stops: [...f.stops, { city: '', nights: '1', transfer: {} }] }))}><Plus size={16}/> Add city</button>
      <p className="subtle">{Number.isInteger(total) && total > 0 ? total + ' nights' + (form.start && total <= 13 ? ' · Ends ' + dateLabel(depart(form.start, total)) : '') : 'Add nights to each stop.'} {total > 13 && ' · Limit: 13 nights'}</p>
    </div>
  </section>
}

export function RouteOverview({ trip: { itinerary: { route }, input } }) {
  return <section className="surface route-overview"><div className="surface-heading"><h2>Route at a glance</h2><p className="subtle">{route.fullDays} full {route.fullDays === 1 ? 'day' : 'days'} without a transfer</p></div>
    {route.cities.length > 0 && <ol className="route-cities">{route.cities.map((stop,i) => <li key={i}>
      <strong>{stop.city}</strong><span>{dateLabel(stop.checkin)} – {dateLabel(stop.checkout)} · {stop.nights} {stop.nights === 1 ? 'night' : 'nights'}</span>
      <a target="_blank" rel="noreferrer" href={bookingLink(stop.city,stop.checkin,stop.checkout,input.travelers)} className="text-link">Check stays <ExternalLink size={13}/></a>
    </li>)}</ol>}
    <ul className="route-legs">{route.legs.map(({from,to,date,estimate},i) => <li key={i}><TrainFront size={15}/><span><strong>{from} → {to}</strong> · {dateLabel(date)}<br/><small>{estimate.hours === undefined ? 'Time not entered' : estimate.hours + ' h estimated'} · {estimate.cost === undefined ? 'Fare not entered' : usd(estimate.cost) + ' group fare estimated'}</small></span></li>)}</ul>
    <p className="subtle">Planning estimates only. Missing fares and return or onward travel are not included in the budget.</p>
  </section>
}

export function TripComparison({ plans, choose }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <section className="surface route-overview compare-results"><h2 ref={heading} tabIndex={-1}>Trip comparison</h2>
    <p className="subtle">Compare the same cost basis: local estimates plus any arrival and intercity fares entered. Costs for destinations without guide data use your budget as a placeholder. Unknown fares and return/onward travel are excluded. Full days exclude arrival, departure and transfer dates.</p>
    <div className="compare-grid">{plans.map((trip,i) => {
      const { input, itinerary } = trip
      const { hours, hoursEntered, legCount, hasMissingFare, fullDays, estimated } = comparisonMetrics(trip)
      return <article className="route-stop compare-card" key={i}><span className="eyebrow">TRIP {i ? 'B' : 'A'}</span><h3>{input.destination}</h3><p className="subtle">{dateLabel(input.start)} – {dateLabel(input.end)} · {input.travelers} {input.travelers === 1 ? 'traveler' : 'travelers'}</p>
        <dl><div><dt>Estimated cost</dt><dd>{usd(estimated)}{hasMissingFare && <small>Missing travel fares</small>}</dd></div>
        <div><dt>Estimated travel</dt><dd>{hours === null ? 'Not estimated' : hours + ' h'}{hoursEntered > 0 && hoursEntered < legCount && <small>Only {hoursEntered} of {legCount} legs entered</small>}</dd></div>
        <div><dt>Full days</dt><dd>{fullDays}</dd></div></dl>
        {itinerary.notice && <p className="subtle">{itinerary.notice}</p>}
        <button className="button primary" onClick={() => choose(trip)}>Open Trip {i ? 'B' : 'A'}</button>
      </article>
    })}</div>
  </section>
}
