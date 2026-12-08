import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, ArrowUpDown, Calculator, CalendarDays, Compass, Heart, MapPin, Plus, Trash2, Wallet } from 'lucide-react'
import { budgetFields, dateLabel, destinations, today, usd } from './destinations.js'
import { api, DestinationCard, Empty, ErrorMessage, Field, SectionTitle } from './ui.jsx'

export function Trips({ trips, user, wishlist, like, openDestination, openTrip, signIn, removeTrip, loading }) {
  const [tab, setTab] = useState('upcoming')
  const [confirm, setConfirm] = useState('')
  const tabs = [['upcoming','Upcoming'], ['past','Past trips'], ['wishlist','Wishlist']]
  const visible = trips.filter(trip => tab === 'past' ? trip.input.end < today() : trip.input.end >= today())
  return <div className="shell content-page"><SectionTitle kicker="YOUR TRAVEL SPACE" title="My Trips" text="Reopen an itinerary, revisit a past trip, or return to your favorite places."><a className="button primary" href="#planner"><Plus size={18}/> New trip</a></SectionTitle>
    <div className="tabs" aria-label="Saved travel views">{tabs.map(([value, label]) => <button className={tab === value ? 'active' : ''} aria-pressed={tab === value} key={value} onClick={() => setTab(value)}>{label}</button>)}</div>
    {tab === 'wishlist' ? (wishlist.length ? <div className="destination-grid">{destinations.filter(p => wishlist.includes(p.id)).map(place => <DestinationCard key={place.id} place={place} saved like={like} open={openDestination}/>)}</div> : <Empty icon={Heart} title="Your wishlist is empty" text="Tap the heart on a destination to save it here."><a className="button secondary" href="#home">Explore destinations</a></Empty>) :
    !user ? <Empty title="Your trips, wherever you go" text="Sign in to save itineraries and access them across devices."><button className="button primary" onClick={signIn}>Sign in</button></Empty> :
    loading ? <p className="subtle">Loading trips…</p> : !visible.length ? <Empty title={tab === 'past' ? 'No past trips yet' : 'No upcoming trips yet'} text={tab === 'past' ? 'Completed trips appear here after their end date.' : 'Generate a plan and save it here when you’re ready.'}><a className="button primary" href="#planner">Plan a trip</a></Empty> :
    <div className="saved-grid">{visible.map(trip => {
      const d = destinations.find(p => trip.input.destination.toLowerCase().startsWith(p.name.toLowerCase()))
      return <article key={trip.id} className="surface saved-trip"><img alt="" src={'/images/' + (d?.id || 'alps') + '.jpg'}/><div><span className="subtle">{trip.owner !== user.id ? 'Shared with you' : trip.itinerary.source === 'gemini' ? 'Gemini itinerary' : 'Guide itinerary'}</span><h2>{trip.input.destination}</h2><p><CalendarDays size={16}/> {dateLabel(trip.input.start)} – {dateLabel(trip.input.end)}</p><div className="button-row"><button className="button secondary" onClick={() => openTrip(trip)}>Open trip <ArrowRight size={16}/></button>{trip.owner === user.id && <button className="button danger" onClick={() => confirm === trip.id ? removeTrip(trip.id).then(() => setConfirm('')) : setConfirm(trip.id)}><Trash2 size={16}/>{confirm === trip.id ? 'Confirm delete' : 'Delete'}</button>}</div></div></article>
    })}</div>}
  </div>
}

const currencyList = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CHF', 'AUD', 'CAD', 'IDR', 'TRY']
export function Exchange() {
  const [from, setFrom] = useState('USD')
  const [to, setTo] = useState('EUR')
  const [amount, setAmount] = useState('100')
  const [quote, setQuote] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const money = (amount, code) => new Intl.NumberFormat(undefined, { style:'currency', currency:code }).format(amount)
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError(''); setQuote(null)
    try { setQuote({ ...await api('/exchange?from=' + from + '&to=' + to), amount: Number(amount) }) } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <section className="surface"><h2><ArrowUpDown size={20}/> Currency converter</h2><form className="form-stack" onSubmit={submit}>
    <Field label="Amount"><input min={0.01} max={100000000} required type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)}/></Field>
    <div className="field-grid"><Field label="From"><select value={from} onChange={e => setFrom(e.target.value)}>{currencyList.map(c => <option key={c}>{c}</option>)}</select></Field><Field label="To"><select value={to} onChange={e => setTo(e.target.value)}>{currencyList.map(c => <option key={c}>{c}</option>)}</select></Field></div>
    <button className="button primary" disabled={busy}>{busy ? 'Fetching rate…' : 'Convert currency'}</button>
    {quote && <div className="currency-result" role="status"><span>{money(quote.amount, quote.base)} equals</span><strong>{money(quote.amount * quote.rate, quote.quote)}</strong>{quote.date && <small>Frankfurter reference rate · {quote.date}</small>}</div>}
    <ErrorMessage error={error}/>
  </form></section>
}
export function Budget({ trip, setTrip, save, busy }) {
  const [standalone, setStandalone] = useState({ estimated: {}, actual: {}, budget: 1500 })
  const estimated = trip?.itinerary.estimated ?? standalone.estimated
  const actual = trip?.actual ?? standalone.actual
  const limit = trip?.input.budget ?? standalone.budget
  const total = data => Object.values(data).reduce((n, x) => n + Number(x || 0), 0)
  const update = (category, value, type) => {
    const amount = Math.max(0, Math.min(1000000, Number(value) || 0))
    if (!trip) setStandalone(state => ({ ...state, [type]:{ ...state[type], [category]:amount } }))
    else if (type === 'actual') setTrip({ ...trip, actual: { ...actual, [category]: amount } })
    else setTrip({ ...trip, itinerary:{ ...trip.itinerary, estimated: { ...estimated, [category]: amount } } })
  }
  const data = budgetFields.map(Category => ({ Category, Estimated: estimated[Category] || 0, Actual: actual[Category] || 0 }))
  return <div className="shell content-page"><SectionTitle kicker="KNOW BEFORE YOU GO" title="Trip Budget" text={trip ? 'Track estimated and actual spending for ' + trip.input.destination + '.' : 'Estimate costs, track actual spending, and convert currencies.'}>{trip && !trip.readOnly && <button onClick={save} disabled={busy} className="button primary"><Wallet size={18}/>{busy ? 'Saving…' : 'Save to trip'}</button>}</SectionTitle>
    <div className="totals-grid"><div className="surface"><span>Target budget</span>{trip ? <strong>{usd(limit)}</strong> : <input aria-label="Target budget in USD" type="number" min="0" max="1000000" value={standalone.budget} onChange={e => setStandalone(s => ({...s, budget: Math.max(0, Math.min(1000000, Number(e.target.value) || 0))}))}/>}</div><div className="surface"><span>Total estimated</span><strong>{usd(total(estimated))}</strong></div><div className="surface"><span>Total spent</span><strong>{usd(total(actual))}</strong></div><div className="surface"><span>{total(actual) > limit ? 'Over budget' : 'Budget remaining'}</span><strong>{usd(Math.abs(limit - total(actual)))}</strong></div></div>
    <div className="budget-grid"><section className="surface"><h2><Calculator size={20}/> Spending breakdown</h2><div className="budget-table"><div className="budget-line budget-head"><span>Category</span><span>Estimated USD</span><span>Actual USD</span></div>{budgetFields.map(name => <div className="budget-line" key={name}><strong>{name}</strong>{['estimated','actual'].map(type => <input key={type} aria-label={name + ' ' + type + ' cost in USD'} type="number" min="0" max="1000000" step="0.01" value={(type === 'actual' ? actual : estimated)[name] ?? ''} placeholder="0" disabled={trip?.readOnly} onChange={e => update(name, e.target.value, type)}/>)}</div>)}</div><div className="chart"><ResponsiveContainer width="100%" height={245}><BarChart data={data} margin={{ left:0, right:7 }}><CartesianGrid stroke="var(--line)" vertical={false}/><XAxis dataKey="Category" tick={{fill:'var(--muted)',fontSize:12}}/><YAxis width={48} tick={{fill:'var(--muted)',fontSize:11}} tickFormatter={usd}/><Tooltip formatter={usd} cursor={{fill:'var(--soft)'}} contentStyle={{background:'var(--surface)',color:'var(--text)',borderColor:'var(--line)'}}/><Legend/><Bar dataKey="Estimated" fill="#2878f2" radius={[4,4,0,0]}/><Bar dataKey="Actual" fill="#13a589" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div></section><Exchange/></div>
  </div>
}

