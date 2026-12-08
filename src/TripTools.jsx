import { useState } from 'react'
import { CalendarCheck, Coins, Download, Route } from 'lucide-react'
import { bookingTypes, formatMinor, getActiveBackup, makeOfflineItinerary, parseMinor, readTripTools, settleExpenses, tripCurrency } from './tripToolsData.js'
import './trip-tools.css'

const optional = (data, name) => String(data.get(name) || '').trim()
const valid = (...textValues) => textValues.every(Boolean)
const newId = () => globalThis.crypto?.randomUUID?.() || 'tool-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
const sections = [['bookings', 'Bookings', CalendarCheck], ['expenses', 'Expenses', Coins], ['backups', 'Backup plans', Route], ['offline', 'Offline', Download]]
function Field({ label, children }) { return <label className="tool-field"><span>{label}</span>{children}</label> }
function DayPicker({ days }) {
  return <Field label="Itinerary day"><select name="day">{days.map((day, i) => <option key={i} value={i + 1}>Day {i + 1}: {day.title}</option>)}</select></Field>
}
function EntryForm({ children, submit, caption, done }) {
  function handle(event) {
    event.preventDefault()
    if (submit(new FormData(event.currentTarget)) !== false) {
      event.currentTarget.reset()
      done?.()
    }
  }
  return <form className="tool-form" onSubmit={handle}>{children}<div><button type="submit" className="button primary">{caption}</button></div></form>
}
function Empty({ children }) { return <p className="subtle tool-empty">{children}</p> }
function ToolRow({ children, onRemove, label }) {
  return <li className="tool-row"><div>{children}</div>{onRemove && <button type="button" className="button small" aria-label={'Remove ' + label} onClick={onRemove}>Remove</button>}</li>
}
function downloadable(trip, includeReferences) {
  const { filename, html } = makeOfflineItinerary(trip, { includeReferences })
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export default function TripTools({ trip, setTrip, editable = true, save, busy = false }) {
  const [view, setView] = useState('bookings')
  const [error, setError] = useState('')
  const [includeReferences, setIncludeReferences] = useState(false)
  const [bookingEdit, setBookingEdit] = useState(null)
  if (trip.readOnly) return null
  const { bookings, people, expenses, backups } = readTripTools(trip.tools)
  const days = trip.itinerary.days
  const currency = tripCurrency(trip)
  const update = fn => setTrip(previous => ({ ...previous, tools: fn(readTripTools(previous.tools)) }))
  const remove = (type, id) => update(tools => ({ ...tools, [type]: tools[type].filter(entry => entry.id !== id) }))
  const append = (type, entry) => update(tools => ({ ...tools, [type]: [...tools[type], entry] }))
  const personName = id => people.find(person => person.id === id)?.name || 'Traveler'
  const reject = message => { setError(message); return false }
  const submitBooking = data => {
    setError('')
    const entry = { id: bookingEdit?.id || newId(), day: Number(data.get('day')), type: data.get('type'), name: optional(data, 'name'), address: optional(data, 'address'), reference: optional(data, 'reference'), notes: optional(data, 'notes') }
    if (!entry.name) return reject('Enter a booking name.')
    if (!bookingEdit && bookings.length >= 60) return reject('This itinerary can store up to 60 bookings.')
    if (bookingEdit) update(tools => ({ ...tools, bookings: tools.bookings.map(booking => booking.id === entry.id ? entry : booking) }))
    else append('bookings', entry)
  }
  const submitExpense = data => {
    setError('')
    const amountMinor = parseMinor(data.get('amount'), currency)
    const payer = data.get('payer')
    const participants = data.getAll('participants')
    const name = optional(data, 'name')
    if (!valid(name, payer)) return reject('Enter an expense name and choose a payer.')
    if (!amountMinor) return reject('Enter a valid positive amount in ' + currency + '.')
    if (!participants.length) return reject('Select at least one traveler to split this expense with.')
    if (expenses.length >= 100) return reject('This itinerary can store up to 100 expenses.')
    append('expenses', { id: newId(), name, amountMinor, payer, participants })
  }
  const addBackup = data => {
    setError('')
    const entry = { id: newId(), day: Number(data.get('day')), active: false, title: optional(data, 'title'), morning: optional(data, 'morning'), afternoon: optional(data, 'afternoon'), evening: optional(data, 'evening') }
    if (!valid(entry.title, entry.morning, entry.afternoon, entry.evening)) return reject('Add a title and a plan for each part of the day.')
    if (backups.length >= 56) return reject('This itinerary can store up to 56 backup plans.')
    append('backups', entry)
  }
  const activate = plan => update(tools => ({ ...tools, backups: tools.backups.map(entry => entry.day === plan.day ? { ...entry, active: !plan.active && entry.id === plan.id } : entry) }))
  const { transfers, balances } = settleExpenses(people, expenses)
  return <section className="shell surface trip-tools" aria-label="Trip tools">
    <div className="tool-intro"><div><h2>Trip tools</h2><p className="subtle">Organize the details of this trip. Your tools are excluded from public share links. Save the trip to keep your changes.</p></div>{editable && save && <button type="button" className="button primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save trip'}</button>}</div>
    <nav aria-label="Choose a trip tool" className="tool-nav">{sections.map(([id, label, Icon]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => { setView(id); setError('') }}><Icon size={17} aria-hidden="true"/>{label}</button>)}</nav>
    {error && <p role="alert" className="notice">{error}</p>}
    {view === 'bookings' && <div className="tool-content"><h3>Booking organizer</h3><p className="subtle">Keep confirmations together by day. Don't enter payment or passport details.</p>
      {editable && <EntryForm key={bookingEdit?.id || 'new-booking'} submit={submitBooking} caption={bookingEdit ? 'Update booking' : 'Add booking'} done={() => setBookingEdit(null)}>
        <div className="tool-fields"><Field label="Itinerary day"><select name="day" defaultValue={bookingEdit?.day || 1}>{days.map((day, i) => <option key={i} value={i + 1}>Day {i + 1}: {day.title}</option>)}</select></Field>
          <Field label="Booking type"><select name="type" defaultValue={bookingEdit?.type}>{bookingTypes.map(type => <option key={type}>{type}</option>)}</select></Field>
          <Field label="Booking name"><input name="name" required maxLength={120} defaultValue={bookingEdit?.name} placeholder="e.g. Hotel Sakura"/></Field>
          <Field label="Address (optional)"><input name="address" maxLength={240} defaultValue={bookingEdit?.address}/></Field>
          <Field label="Private confirmation reference (optional)"><input name="reference" maxLength={120} defaultValue={bookingEdit?.reference} autoComplete="off"/></Field>
          <Field label="Notes (optional)"><input name="notes" maxLength={500} defaultValue={bookingEdit?.notes}/></Field>
        </div>{bookingEdit && <button type="button" className="button small" onClick={() => setBookingEdit(null)}>Cancel edit</button>}
      </EntryForm>}
      {bookings.length ? <ul className="tool-list">{[...bookings].sort((a, b) => a.day - b.day).map(entry => <ToolRow key={entry.id} label={entry.name} onRemove={editable ? () => { remove('bookings', entry.id); if (bookingEdit?.id === entry.id) setBookingEdit(null) } : null}><strong>Day {entry.day} · {entry.type}: {entry.name}</strong>{entry.address && <p>{entry.address}</p>}{entry.reference && <p className="subtle">Reference: {entry.reference}</p>}{entry.notes && <p>{entry.notes}</p>}{editable && <button type="button" className="button small" aria-label={'Edit ' + entry.name} onClick={() => setBookingEdit(entry)}>Edit</button>}</ToolRow>)}</ul> : <Empty>No bookings added.</Empty>}
    </div>}
    {view === 'expenses' && <div className="tool-content"><h3>Group expenses</h3><p className="subtle">Track costs in {currency}. Each expense is split evenly among the selected travelers. Any leftover smallest units go to the first selected travelers in the list.</p>
      {editable && <EntryForm caption="Add traveler" submit={data => { setError(''); const name = optional(data, 'name'); if (!name) return reject('Enter a traveler name.'); if (people.some(person => person.name.toLowerCase() === name.toLowerCase())) return reject('Use a different name so travelers can be told apart.'); if (people.length >= 30) return reject('This itinerary can store up to 30 travelers.'); append('people', { id: newId(), name }) }}><Field label="Traveler name"><input required name="name" maxLength={80} placeholder="e.g. Maya"/></Field></EntryForm>}
      {people.length > 0 && <ul className="tool-chips" aria-label="Travelers">{people.map(person => { const used = expenses.some(expense => expense.payer === person.id || expense.participants.includes(person.id)); return <li key={person.id}><span>{person.name}</span>{editable && !used && <button type="button" aria-label={'Remove traveler ' + person.name} onClick={() => remove('people', person.id)}>×</button>}</li> })}</ul>}
      {editable && people.length > 0 && <EntryForm caption="Add expense" submit={submitExpense}>
        <div className="tool-fields"><Field label="Expense name"><input name="name" required maxLength={120} placeholder="e.g. Dinner"/></Field>
          <Field label={'Amount (' + currency + ')'}><input name="amount" inputMode="decimal" required maxLength={15} placeholder="0.00"/></Field>
          <Field label="Paid by"><select name="payer" required defaultValue=""><option value="" disabled>Choose a traveler</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field></div>
        <fieldset className="tool-participants"><legend>Split among</legend>{people.map(person => <label key={person.id}><input type="checkbox" name="participants" value={person.id}/>{person.name}</label>)}</fieldset>
      </EntryForm>}
      {expenses.length ? <><ul className="tool-list">{expenses.map(entry => <ToolRow key={entry.id} label={entry.name} onRemove={editable ? () => remove('expenses', entry.id) : null}><strong>{entry.name} · {formatMinor(entry.amountMinor, currency)}</strong><p>Paid by {personName(entry.payer)} · Split among {entry.participants.map(personName).join(', ')}</p></ToolRow>)}</ul>
        <h4>Net balances</h4><ul className="tool-list">{people.map(person => { const amount = balances.get(person.id); return <li key={person.id}>{person.name}: {amount > 0 ? 'gets back ' : amount < 0 ? 'owes ' : ''}{formatMinor(Math.abs(amount), currency)}</li> })}</ul>
        <h4>Suggested settlements</h4>{transfers.length ? <ul className="tool-list">{transfers.map(({ from, to, amountMinor }) => <li key={from + '-' + to}>{personName(from)} pays {personName(to)} <strong>{formatMinor(amountMinor, currency)}</strong></li>)}</ul> : <Empty>Everyone is settled up.</Empty>}</> : <Empty>Add travelers, then record the first expense.</Empty>}
    </div>}
    {view === 'backups' && <div className="tool-content"><h3>Day backup plans</h3><p className="subtle">Save an alternative for rain, delays, or a change of plans. Use it in your private itinerary and offline download without changing the public plan.</p>
      {editable && <EntryForm caption="Add backup plan" submit={addBackup}>
        <div className="tool-fields"><DayPicker days={days}/><Field label="Backup title"><input name="title" required maxLength={100} placeholder="e.g. Rainy day indoors"/></Field>
          {['morning', 'afternoon', 'evening'].map(slot => <Field key={slot} label={slot[0].toUpperCase() + slot.slice(1)}><textarea name={slot} required maxLength={400} rows={2}/></Field>)}</div>
      </EntryForm>}
      {backups.length ? <ul className="tool-list">{[...backups].sort((a, b) => a.day - b.day).map(entry => <ToolRow key={entry.id} label={entry.title} onRemove={editable ? () => remove('backups', entry.id) : null}><strong>Day {entry.day} · {entry.title}</strong>{getActiveBackup(trip.tools, entry.day)?.id === entry.id && <span className="tool-active">Active</span>}
        <p>{entry.morning} / {entry.afternoon} / {entry.evening}</p>{editable && <button type="button" className="button small" onClick={() => activate(entry)}>{entry.active ? 'Restore original plan' : 'Use this backup'}</button>}</ToolRow>)}</ul> : <Empty>No alternate day plans yet.</Empty>}
    </div>}
    {view === 'offline' && <div className="tool-content"><h3>Offline itinerary</h3><p className="subtle">Download a self-contained HTML file with the day plans, stops, and booking names and addresses. Open it in any browser without a connection. Active private backups replace the corresponding day plans in this file. Expenses, booking notes, and your journal are never included.</p>
      <label className="tool-checkbox"><input type="checkbox" checked={includeReferences} onChange={e => setIncludeReferences(e.target.checked)}/> Include private booking references</label>
      {includeReferences && <p className="notice" role="status">Anyone who has this file can read your booking references. Don't upload or share it publicly.</p>}
      <button type="button" className="button primary" onClick={() => { downloadable(trip, includeReferences); setIncludeReferences(false) }}><Download size={18} aria-hidden="true"/> Download offline itinerary</button>
    </div>}
  </section>
}
