import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowDownUp, ArrowUpRight, CalendarDays, CloudSun, Compass, Flame, Globe2, Heart, Landmark, MapPin, Mountain, Palmtree, Search, SlidersHorizontal, Sparkles, Star, UsersRound, Waves } from 'lucide-react'
import { AnimatePresence } from 'framer-motion'
import { bookingLink, categories, dateLabel, destinations, mapLink, today } from './destinations.js'
import { api, DestinationCard, Empty, ErrorMessage, Field, FilterInput, Modal } from './ui.jsx'
const TripMap = lazy(() => import('./TripMap.jsx').then(module => ({ default: module.TripMap })))

const categoryIcons = [Compass, Palmtree, Mountain, Flame, Landmark, Globe2]
const todayDate = () => today()
export default function Explore({ startPlan, wishlist, like, open, onAssistant }) {
  const [category, setCategory] = useState(categories[0])
  const [query, setQuery] = useState('')
  const [budget, setBudget] = useState('')
  const [sort, setSort] = useState('recommended')
  const [showFilters, setShowFilters] = useState(false)
  const [date, setDate] = useState('')
  const dateRef = useRef(null)
  const exploreRef = useRef(null)
  const places = destinations.filter(d => (category === categories[0] || d.tags.includes(category)) && (d.name + ' ' + d.country).toLowerCase().includes(query.trim().toLowerCase()) && (!budget || d.cost <= Number(budget))).sort((a, b) => sort === 'cost' ? a.cost - b.cost : sort === 'name' ? a.name.localeCompare(b.name) : 0)
  function submit(e) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    startPlan({ destination: data.get('destination').trim(), start: data.get('start'), travelers: Number(data.get('travelers')) })
  }
  return <>
    <section className="hero">
      <div className="hero-shade"></div>
      <div className="shell hero-content">
        <span className="hero-badge"><Sparkles size={15}/> YOUR AI TRAVEL COMPANION</span>
        <h1>Explore more.<br/><em>Plan smarter.</em></h1>
        <p>Discover extraordinary places and create a personalized trip in minutes.</p>
        <form className="hero-search" onSubmit={submit}>
          <label className="hero-field hero-destination"><span className="hero-field-icon"><MapPin size={22}/></span><span><strong>Destination</strong><input name="destination" list="home-destinations" maxLength={120} placeholder="Where to?" aria-label="Destination" autoComplete="off"/><datalist id="home-destinations">{destinations.map(d => <option key={d.id} value={d.name}>{d.country}</option>)}</datalist></span></label>
          <label className="hero-field hero-date" onClick={() => { try { dateRef.current?.showPicker?.() } catch {} }}><span className="hero-field-icon"><CalendarDays size={21}/></span><span><strong>Travel dates</strong><span className="hero-date-control"><input ref={dateRef} name="start" type="date" min={todayDate()} value={date} onChange={e => setDate(e.target.value)} aria-label="Trip start date"/><span>{date ? dateLabel(date) : 'Add dates'}</span></span></span></label>
          <label className="hero-field"><span className="hero-field-icon"><UsersRound size={21}/></span><span><strong>Travelers</strong><select name="travelers" defaultValue="2" aria-label="Travelers">{Array.from({length: 12}, (_, i) => <option value={i+1} key={i}>{i+1} {i === 0 ? 'traveler' : 'travelers'}</option>)}</select></span></label>
          <button className="button hero-cta"><Sparkles size={18}/> Plan my trip</button>
        </form>
        <div className="hero-caption"><MapPin size={15}/> Swiss Alps, Switzerland</div>
      </div>
    </section>
    <section className="shell explore-section" id="destinations" ref={exploreRef}>
      <div className="explore-heading">
        <div><div className="eyebrow"><span/> FIND YOUR NEXT ADVENTURE</div><h2>Explore destinations</h2><p>From coastal escapes to mountain hideaways, find a place that feels like you.</p></div>
        <button className="button browse-button" onClick={() => { setCategory(categories[0]); setQuery(''); setBudget(''); setSort('recommended'); setShowFilters(true) }}><SlidersHorizontal size={17}/> Browse all <ArrowDown size={15}/></button>
      </div>
      <div className="category-bar" aria-label="Destination categories">
        {categories.map((item, i) => { const Icon = categoryIcons[i]; return <button key={item} className={'chip ' + (category === item ? 'active' : '')} aria-pressed={category === item} onClick={() => setCategory(item)}><Icon size={16}/>{item}</button> })}
        <button className={'chip filter-trigger ' + (showFilters ? 'active' : '')} aria-pressed={showFilters} onClick={() => setShowFilters(v => !v)}><SlidersHorizontal size={16}/> Filters</button>
      </div>
      {showFilters && <div className="filter-panel"><FilterInput value={query} onChange={setQuery}/><label><span className="sr-only">Daily budget</span><select value={budget} onChange={e => setBudget(e.target.value)}><option value="">Any daily budget</option><option value="100">Up to $100/day</option><option value="150">Up to $150/day</option><option value="200">Up to $200/day</option></select></label><label><span className="sr-only">Sort</span><select value={sort} onChange={e => setSort(e.target.value)}><option value="recommended">Recommended</option><option value="cost">Lowest estimate</option><option value="name">Name A–Z</option></select></label></div>}
      {places.length ? <div className="destination-grid"><AnimatePresence initial={false} mode="popLayout">{places.map(place => <DestinationCard key={place.id} place={place} saved={wishlist.includes(place.id)} like={like} open={open}/>)}</AnimatePresence></div> : <Empty icon={Search} title="No destinations match" text="Try a different category, search term, or daily budget." />}
      <div className="inspiration"><span className="inspiration-icon"><Sparkles size={26}/></span><div><h3>Somewhere new sounds good.</h3><p>Get destination ideas tailored to the way you like to travel.</p></div><button className="button primary" onClick={onAssistant}><Sparkles size={17}/> Ask the assistant</button></div>
    </section>
  </>
}

const weatherLabel = code => code === 0 ? 'Clear' : code <= 2 ? 'Partly cloudy' : code === 3 ? 'Overcast' : code <= 48 ? 'Fog' : code <= 57 ? 'Drizzle' : code <= 67 ? 'Rain' : code <= 77 ? 'Snow' : code <= 82 ? 'Rain showers' : code <= 86 ? 'Snow showers' : 'Thunderstorm'
export function DestinationDetail({ place, close, startPlan, wishlist, like, user, signIn, config }) {
  const [tab, setTab] = useState('overview')
  const [weather, setWeather] = useState(null)
  const [reviews, setReviews] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    if (tab === 'overview') api('/weather?lat=' + place.lat + '&lon=' + place.lon, { signal: controller.signal }).then(setWeather).catch(e => { if (e.name !== 'AbortError') setWeather({ error: e.message }) })
    if (tab === 'reviews') api('/reviews/' + place.id, { signal: controller.signal }).then(setReviews).catch(e => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [place, tab])
  async function review(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const form = e.currentTarget
    const data = new FormData(form)
    try { await api('/reviews/' + place.id, { method: 'PUT', data: { rating: Number(data.get('rating')), body: data.get('body') } }); setReviews(await api('/reviews/' + place.id)); form.reset() } catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <Modal title={place.name + ', ' + place.country} onClose={close} wide>
    <img className="detail-photo" src={'/images/' + place.id + '.jpg'} alt={place.name} />
    <div className="tabs" aria-label="Destination details">{['overview', 'map', 'reviews'].map(s => <button key={s} className={tab === s ? 'active' : ''} aria-pressed={tab === s} onClick={() => { setTab(s); setError('') }}>{s}</button>)}</div>
    {tab === 'overview' && <div className="detail-overview">
      <p>{place.description}</p><div className="summary-grid"><div><h3>Best time to visit</h3><p>{place.season}</p></div><div><h3>Getting around</h3><p>{place.transport}</p></div><div><h3>Where to stay</h3><p>{place.stay}</p><a className="text-link" href={bookingLink(place.name)} target="_blank" rel="noreferrer">Check hotel availability <ArrowUpRight size={14}/></a></div><div><h3><CloudSun size={18}/> Current weather</h3>{weather?.current ? <><p>{Math.round(weather.current.temperature_2m)}°C · {weatherLabel(weather.current.weather_code)}</p><small>Open-Meteo · {weather.current.time.replace('T', ' ')} local time</small>{weather.daily?.time?.length > 1 && <ul className="forecast" aria-label="Next three days">{weather.daily.time.slice(1,4).map((day,i) => <li title={weatherLabel(weather.daily.weather_code[i+1])} key={day}><span>{dateLabel(day)}</span><strong>{Math.round(weather.daily.temperature_2m_min[i+1])}° / {Math.round(weather.daily.temperature_2m_max[i+1])}°</strong></li>)}</ul>}</> : <p>{weather?.error || 'Fetching current conditions…'}</p>}</div></div>
    </div>}
    {tab === 'map' && <Suspense fallback={<p className="subtle">Loading map…</p>}><TripMap stops={place.stops.map(([name, lat, lon, kind]) => ({ name, lat, lon, kind }))} center={[place.lat, place.lon]} config={config}/></Suspense>}
    {tab === 'reviews' && <div className="review-list"><ErrorMessage error={error}/>{reviews === null ? <p>Loading reviews…</p> : reviews.length ? reviews.map((r, i) => <article key={i} className="review"><div><strong>{r.name}</strong><span><Star size={15} fill="currentColor"/> {r.rating}/5</span></div><p>{r.body}</p></article>) : <p>No traveler reviews yet.</p>}
      {user ? <form className="form-stack" onSubmit={review}><Field label="Your rating"><select defaultValue="5" name="rating">{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} / 5</option>)}</select></Field><Field label="Your review"><textarea name="body" minLength={8} maxLength={1800} required placeholder="Share something helpful about your visit" /></Field><button disabled={busy} className="button secondary">Publish review</button></form> : <button className="button secondary" onClick={signIn}>Sign in to review</button>}
    </div>}
    <div className="button-row detail-actions"><button className="button primary" onClick={() => startPlan({ destination: place.name })}><Sparkles size={17}/> Plan a trip</button><button className="button secondary" onClick={() => like(place.id)}><Heart size={17} fill={wishlist.includes(place.id) ? 'currentColor' : 'none'}/>{wishlist.includes(place.id) ? 'Saved to wishlist' : 'Save destination'}</button></div>
  </Modal>
}

