import { lazy, Suspense, useEffect, useState } from 'react'
import { ArrowUpRight, BedDouble, CalendarDays, Check, ChevronDown, Clipboard, ExternalLink, Link2, LoaderCircle, Map, NotebookPen, Pencil, Sparkles, TrainFront, UserPlus, Wallet, X } from 'lucide-react'
import { bookingLink, dateLabel, dayCount, destinations, styles, today, usd } from './destinations.js'
import { api, ErrorMessage, Field, Modal, SectionTitle } from './ui.jsx'
import { RouteFields, RouteOverview, TripComparison, toTripInput } from './RoutePlanner.jsx'
import { getActiveBackup } from './tripToolsData.js'
import './route-planner.css'
const TripMap = lazy(() => import('./TripMap.jsx').then(module => ({ default: module.TripMap })))

const formDefaults = user => ({ origin: user?.preferences.home || '', destination: '', start: '', end: '', travelers: 2, budget: 1500, style: user?.preferences.style || 'Any style', activities: '' })
const addDays = (value, days) => new Date(Date.parse(value) + days * 86400000).toISOString().slice(0, 10)
export function PlannerForm({ seed, user, generate, ai }) {
  const [forms, setForms] = useState(() => {
    const value = { ...formDefaults(user), ...Object.fromEntries(Object.entries(seed || {}).filter(([,v]) => v !== '' && v !== undefined)) }
    if (value.start && !value.end) value.end = addDays(value.start, 3)
    if (value.stops) { value.multi = true; value.destination = value.stops[0].city }
    return [value, null]
  })
  const [active, setActive] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState(null)
  const form = forms[active]
  const setForm = change => { setForms(list => list.map((item, i) => i === active ? change(item) : item)); setResults(null); setError('') }
  const bind = key => ({ name: key, value: form[key], disabled: busy, onChange: e => {
    const value = e.target.value
    setForm(f => ({ ...f, [key]: value, ...(key === 'start' && value && (!f.end || f.end < value || dayCount(value, f.end) > 14) ? { end: addDays(value, 3) } : {}) }))
  } })
  function toggleCompare() {
    setResults(null); setError('')
    if (forms[1]) { setForms([forms[0], null]); setActive(0) }
    else { setForms([forms[0], structuredClone(forms[0])]); setActive(1) }
  }
  async function submit(e) {
    e.preventDefault()
    setError(''); setBusy(true)
    try {
      const inputs = forms.filter(Boolean).map((value, i) => {
        try { return toTripInput(value) }
        catch (err) { setActive(i); throw new Error((forms[1] ? 'Trip ' + (i ? 'B' : 'A') + ': ' : '') + err.message) }
      })
      const plans = await Promise.all(inputs.map(async input => ({ input, itinerary: await api('/plan', { method: 'POST', data: input }), actual: {}, journal: '' })))
      if (plans.length === 2) setResults(plans)
      else generate(plans[0])
    } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <div className="shell content-page"><SectionTitle kicker="YOUR NEXT ADVENTURE" title="AI Trip Planner" text="Choose where you’re going and how you like to travel."/>
    <div className="planner-layout"><form className="surface form-stack planner-form" onSubmit={submit}>
      <div className="surface-heading route-toolbar"><h2>Trip details</h2><button type="button" disabled={busy} className="button secondary" onClick={toggleCompare}>{forms[1] ? 'Back to one trip' : 'Compare two trips'}</button></div>
      {forms[1] && <><div className="tabs" aria-label="Trips to compare">{['Trip A', 'Trip B'].map((label, i) => <button type="button" disabled={busy} key={label} className={active === i ? 'active' : ''} aria-pressed={active === i} onClick={() => { setActive(i); setError('') }}>{label}</button>)}</div><p className="subtle">Trip B starts as a copy of Trip A. Change its destination, dates or nights, and add transfer estimates for a fairer comparison.</p></>}
      <div className="field-grid">
      <Field label="Starting location"><input required maxLength={100} placeholder="e.g. Mumbai" {...bind('origin')}/></Field>
      <Field label="Trip type"><select disabled={busy} value={form.multi ? 'multi' : 'single'} onChange={e => {
        const multi = e.target.value === 'multi'
        setForm(f => ({ ...f, multi, ...(multi && !f.stops ? { stops: [{ city: f.destination, nights: '2', transfer: f.arrival || {} }, { city: '', nights: '1', transfer: {} }] } : {}) }))
      }}><option value="single">One destination</option><option value="multi">Multi-city route</option></select></Field>
      {!form.multi && <Field label="Destination"><input required maxLength={120} list="planner-places" placeholder="e.g. Kyoto" {...bind('destination')}/></Field>}
      <Field label="Start date"><input required type="date" min={today()} {...bind('start')}/></Field>
      {!form.multi && <Field label="End date"><input required type="date" min={form.start || today()} max={form.start ? addDays(form.start, 13) : undefined} {...bind('end')}/></Field>}
      <Field label="Travelers"><input required type="number" min="1" max="30" {...bind('travelers')}/></Field>
      <Field label="Total budget (USD)"><input required type="number" min="1" max="1000000" step="0.01" {...bind('budget')}/></Field>
      </div>
      <datalist id="planner-places">{destinations.map(d => <option value={d.name} key={d.id}>{d.country}</option>)}</datalist>
      <RouteFields form={form} setForm={setForm} busy={busy}/>
      <Field label="Travel style"><select {...bind('style')}>{styles.map(s => <option key={s}>{s}</option>)}</select></Field>
      <Field label="Preferred activities"><textarea maxLength={160} rows="3" placeholder="e.g. Local markets, day hikes, and vegetarian restaurants" {...bind('activities')}/></Field>
      <ErrorMessage error={error}/>
      <button disabled={busy} className="button primary">{busy ? <LoaderCircle className="spin" size={18}/> : <Sparkles size={18}/>} {busy ? 'Building itinerary…' : forms[1] ? 'Compare trips' : 'Generate itinerary'}</button>
      {form.multi ? <p className="subtle">Multi-city routes use the destination guide and the fares and times you enter.</p> : !ai && <p className="subtle">Using the destination guide. Connect Gemini to generate full AI itineraries.</p>}
    </form><aside className="planner-aside"><img src="/images/kyoto.jpg" alt="Historic Kyoto lane"/><div><span className="eyebrow light"><span/> MADE FOR YOUR TRIP</span><h2>Start with a plan.</h2><p>Explore day-by-day stops, food and stay ideas, and a budget you can adjust as you go.</p></div></aside></div>
    {results && <TripComparison plans={results} choose={generate}/>}
  </div>
}
export function Itinerary({ trip, openEdit, setTrip, user, config, save, sharing, openShare, openAssistant }) {
  const [tab, setTab] = useState('itinerary')
  const [day, setDay] = useState(0)
  const [expanded, setExpanded] = useState(0)
  const [editing, setEditing] = useState(null)
  const { input, itinerary, readOnly } = trip
  const activeBackup = i => readOnly ? null : getActiveBackup(trip.tools, i + 1)
  const place = destinations.find(d => input.destination.toLowerCase().startsWith(d.name.toLowerCase()))
  const date = dateLabel(input.start) + (input.start === input.end ? '' : ' – ' + dateLabel(input.end))
  return <div className="shell content-page itinerary-page"><SectionTitle kicker={itinerary.source === 'gemini' ? 'GEMINI ITINERARY' : 'DESTINATION GUIDE ITINERARY'} title={input.destination} text={date + ' · ' + input.travelers + (input.travelers === 1 ? ' traveler' : ' travelers') + ' · From ' + input.origin}>
    {!readOnly && <div className="button-row"><button className="button secondary" onClick={openEdit}><Pencil size={17}/> Edit trip details</button><button className="button primary" onClick={save} disabled={sharing}><Check size={17}/>{sharing ? 'Saving…' : 'Save trip'}</button>{trip.id && trip.owner === user?.id && <button className="button secondary" onClick={openShare}><Link2 size={17}/> Share</button>}</div>}
  </SectionTitle>
    {itinerary.notice && <p className="notice">{itinerary.notice}</p>}
    {itinerary.route && <RouteOverview trip={trip}/>}
    <div className="tabs" aria-label="Trip views">{(readOnly ? ['itinerary', 'map'] : ['itinerary','map','journal']).map(name => <button key={name} className={tab === name ? 'active' : ''} aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
    {tab === 'itinerary' && <div className="itinerary-grid">
      <section className="surface">
        <h2>Day-by-day plan</h2><div className="days-list">{itinerary.days.map((item, i) => { const backup = activeBackup(i); const shown = backup || item; return <article className="day-card" key={i}><button className="day-head" aria-expanded={expanded === i} onClick={() => setExpanded(expanded === i ? -1 : i)}><span className="day-count">Day {i+1}</span><strong>{shown.title}{backup && <small className="route-day-city">Private backup in use</small>}{item.kind === 'stay' && <small className="route-day-city">{item.city}</small>}</strong><ChevronDown size={18} className={expanded === i ? 'flipped' : ''}/></button>
          {expanded === i && <div className="day-body">{['morning', 'afternoon', 'evening'].map(slot => <div key={slot} className="time-slot"><strong>{slot}</strong><p>{shown[slot]}</p></div>)}<div className="button-row">{!backup && item.stops.length > 0 && <button className="text-button" onClick={() => { setDay(i); setTab('map') }}><Map size={16}/> Show on map</button>}{!readOnly && <button className="text-button" onClick={() => setEditing(i)}><Pencil size={15}/> {backup ? 'Edit original day' : 'Edit this day'}</button>}</div></div>}
        </article> })}</div>
      </section>
      <aside className="surface trip-summary"><h2>Trip at a glance</h2><div><CalendarDays size={18}/><span><strong>Best time to visit</strong><p>{itinerary.season}</p></span></div><div><TrainFront size={18}/><span><strong>Transportation</strong><p>{itinerary.transport}</p></span></div><div><BedDouble size={18}/><span><strong>Where to stay</strong><p>{itinerary.stay}</p><>{!input.stops && <a className="text-link" target="_blank" rel="noreferrer" href={bookingLink(input.destination, input.start, input.end === input.start ? addDays(input.end, 1) : input.end, input.travelers)}>Check hotel availability <ExternalLink size={14}/></a>}</></span></div><div><Wallet size={18}/><span><strong>{usd(Object.values(itinerary.estimated).reduce((n, x) => n + x, 0))} estimated</strong><p>{itinerary.tips}</p>{!readOnly && <a className="text-link" href="#budget">Open budget dashboard <ArrowUpRight size={14}/></a>}</span></div>
      {!readOnly && <button className="button secondary" onClick={openAssistant}><Sparkles size={17}/> Ask about this trip</button>}</aside>
    </div>}
    {tab === 'map' && <section className="surface"><div className="surface-heading"><h2>Daily stops</h2><select aria-label="Map itinerary day" value={day} onChange={e => setDay(Number(e.target.value))}>{itinerary.days.map((item, i) => <option key={i} value={i}>Day {i + 1} · {item.title}</option>)}</select></div>{activeBackup(day) && <p className="subtle">This day uses a private backup. The original stops are hidden.</p>}<Suspense fallback={<p className="subtle">Loading map…</p>}><TripMap stops={activeBackup(day) ? [] : itinerary.days[day]?.stops || []} center={(() => { const city = itinerary.days[day]?.city; const mapPlace = city ? destinations.find(p => city.toLowerCase() === p.name.toLowerCase() || city.toLowerCase().startsWith(p.name.toLowerCase() + ',')) : place; return mapPlace ? [mapPlace.lat, mapPlace.lon] : undefined })()} config={config}/></Suspense></section>}
    {tab === 'journal' && !readOnly && <section className="surface form-stack"><h2><NotebookPen size={20}/> Travel journal</h2><Field label="Trip notes"><textarea rows={10} maxLength={12000} value={trip.journal} placeholder="Save memories, useful addresses, and favorite moments." onChange={e => setTrip({ ...trip, journal: e.target.value })}/></Field><button className="button primary" onClick={save} disabled={sharing}>{sharing ? 'Saving…' : 'Save journal'}</button></section>}
    {editing !== null && <Modal title={'Edit day ' + (editing + 1)} onClose={() => setEditing(null)}><form className="form-stack" onSubmit={e => {
      e.preventDefault(); const changes = Object.fromEntries(new FormData(e.currentTarget)); const days = trip.itinerary.days.map((item, i) => i === editing ? { ...item, ...changes } : item)
      setTrip({ ...trip, itinerary: { ...trip.itinerary, days } }); setEditing(null)
    }}><Field label="Title"><input required name="title" maxLength={100} defaultValue={itinerary.days[editing].title}/></Field>{['morning','afternoon','evening'].map(slot => <Field key={slot} label={slot[0].toUpperCase()+slot.slice(1)}><textarea required maxLength={400} name={slot} defaultValue={itinerary.days[editing][slot]}/></Field>)}<button className="button primary">Apply changes</button></form></Modal>}
  </div>
}
export function ShareTrip({ trip, close, notify, config }) {
  const [url, setUrl] = useState('')
  const [inviteLink, setInviteLink] = useState('')
  const [members, setMembers] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revoking, setRevoking] = useState(false)
  useEffect(() => { const controller = new AbortController(); api('/trips/' + trip.id + '/collaborators', { signal: controller.signal }).then(setMembers).catch(e => { if (e.name !== 'AbortError') setError(e.message) }); return () => controller.abort() }, [trip.id])
  async function run(fn) { setBusy(true); setError(''); try { await fn() } catch (err) { setError(err.message) } finally { setBusy(false) } }
  const base = '/trips/' + trip.id
  return <Modal title="Share your trip" onClose={close}><div className="form-stack">
    <p>Anyone with the link can read the itinerary. The link leaves out your journal, bookings, expenses, and backup plans.</p>
    {url && <Field label="Read-only link"><input readOnly value={url} onFocus={e => e.target.select()}/></Field>}
    <div className="button-row"><button className="button primary" disabled={busy} onClick={() => run(async () => {
      const link = url || (await api(base + '/share', { method:'POST', data: {} })).url; setUrl(link)
      try { await navigator.clipboard.writeText(link); notify('Link copied') } catch { notify('Link ready to select and copy') }
    })}><Clipboard size={16}/>{url ? 'Copy link' : 'Create link'}</button><button className="button secondary" disabled={busy} onClick={() => { if (!revoking) setRevoking(true); else run(async () => { await api(base + '/share', { method:'DELETE' }); setUrl(''); setRevoking(false); notify('Share link revoked') }) }}>{revoking ? 'Confirm revocation' : 'Revoke link'}</button></div>
    <hr/><h3>Invite a collaborator</h3><p className="subtle">{config.email ? 'Collaborators can edit the itinerary, budget, and journal.' : 'Create a private invite link to send to someone who can edit the trip.'}</p>
    <form className="form-stack" onSubmit={e => {
      e.preventDefault(); const form = e.currentTarget; const email = new FormData(form).get('email')
      run(async () => { const result = await api(base + '/collaborators', { method:'POST', data:{email} }); setMembers(await api(base + '/collaborators')); form.reset(); setInviteLink(result.inviteUrl || ''); notify(result.emailed ? 'Invitation emailed' : result.inviteUrl ? 'Private invitation ready' : 'Collaborator added') })
    }}><Field label="Email address"><input type="email" name="email" required maxLength={254}/></Field><button className="button secondary" disabled={busy}><UserPlus size={17}/> Invite collaborator</button></form>
    {inviteLink && <><Field label="Private invitation link"><input readOnly value={inviteLink} onFocus={e => e.target.select()}/></Field><button className="button secondary" onClick={async () => { try { await navigator.clipboard.writeText(inviteLink); notify('Invitation copied') } catch { notify('Select the invitation link to copy it') } }}><Clipboard size={16}/> Copy private invitation</button></>}
    {members.length > 0 && <ul className="member-list">{members.map(member => <li key={member.key}><span>{member.email}{member.pending ? ' · pending' : ''}</span><button className="icon-button" aria-label={'Remove ' + member.email} onClick={() => run(async () => { await api(base + '/collaborators?key=' + encodeURIComponent(member.key), { method:'DELETE' }); setMembers(list => list.filter(m => m.key !== member.key)) })}><X size={16}/></button></li>)}</ul>}
    <ErrorMessage error={error}/>
  </div></Modal>
}

