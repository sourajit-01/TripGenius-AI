import React, { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Compass, X } from 'lucide-react'
import { MotionConfig } from 'framer-motion'
import '@fontsource-variable/inter'
import '@fontsource-variable/manrope'
import './style.css'
import Explore, { DestinationDetail } from './Explore.jsx'
import { Itinerary, PlannerForm, ShareTrip } from './Planner.jsx'
import { Assistant } from './Assistant.jsx'
import { WorldPreview } from './WorldPreview.jsx'
import { api, Auth, Brand, Empty, ErrorMessage, Header, Modal, Profile, Toast } from './ui.jsx'
import { styles } from './destinations.js'

const TripTools = lazy(() => import('./TripTools.jsx'))
const Budget = lazy(() => import('./Dashboards.jsx').then(module => ({ default: module.Budget })))
const Trips = lazy(() => import('./Dashboards.jsx').then(module => ({ default: module.Trips })))
const pages = ['home','planner','trips','budget','itinerary']
const readPage = () => pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'
const initialQuery = new URLSearchParams(location.search)
const initialAuth = initialQuery.get('auth')
const defaultConfig = { ai: false, google: false, mapbox: '', email: false }
function readStorage(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch {} }
function App() {
  const [page,setPage] = useState(readPage)
  const [dark,setDark] = useState(false)
  const [config,setConfig] = useState(defaultConfig)
  const [user,setUser] = useState(null)
  const [userLoading,setUserLoading] = useState(true)
  const [guestLikes,setGuestLikes] = useState(() => readStorage('tg-wishlist', []))
  const [savedLikes,setSavedLikes] = useState([])
  const [trips,setTrips] = useState([])
  const [loading,setLoading] = useState(false)
  const [trip,setTrip] = useState(null)
  const [editing,setEditing] = useState(null)
  const [seed,setSeed] = useState({})
  const [formKey,setFormKey] = useState(0)
  const [detail,setDetail] = useState(null)
  const [modal,setModal] = useState(initialAuth ? 'auth' : null)
  const [register,setRegister] = useState(false)
  const [message,setMessage] = useState('')
  const [alert,setAlert] = useState('')
  const [assistant,setAssistant] = useState(false)
  const [saving,setSaving] = useState(false)
  const [invite,setInvite] = useState(initialQuery.get('invite'))
  const [inviteBusy,setInviteBusy] = useState(false)
  const wishlist = user ? savedLikes : guestLikes
  const timer = useRef(null)

  function notify(text) {
    clearTimeout(timer.current); setMessage(text)
    timer.current = setTimeout(() => setMessage(''), 3200)
  }
  function navigate(name) { if (location.hash !== '#' + name) location.hash = name; setPage(name) }
  useEffect(() => {
    const go = () => { setPage(readPage()); setAlert(''); window.scrollTo(0, 0) }
    addEventListener('hashchange',go)
    return () => { removeEventListener('hashchange',go); clearTimeout(timer.current) }
  }, [])
  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => {
    api('/config').then(setConfig).catch(() => {})
    api('/auth/me').then(setUser).catch(() => {}).finally(() => setUserLoading(false))
    const shared = initialQuery.get('trip')
    if (shared) api('/shared/' + encodeURIComponent(shared)).then(t => { setTrip(t); navigate('itinerary') }).catch(e => setAlert(e.message))
    if (initialAuth) {
      initialQuery.delete('auth')
      history.replaceState(null, '', location.pathname + (initialQuery.size ? '?' + initialQuery : '') + location.hash)
    }
  }, [])
  useEffect(() => {
    if (!user) return
    let alive = true
    setLoading(true)
    Promise.all([api('/wishlist'),api('/trips')]).then(([likes, list]) => { if(alive) { setSavedLikes(likes); setTrips(list) } }).catch(error => { if(alive) setAlert(error.message) }).finally(() => { if(alive) setLoading(false) })
    return () => { alive = false }
  }, [user?.id])

  function signIn() { setDetail(null); setRegister(false); setModal('auth') }
  async function authenticate(current) {
    setUser(current); setModal(null); notify('Signed in')
    if (!guestLikes.length) return
    try {
      await Promise.all(guestLikes.map(id => api('/wishlist/' + id, { method:'PUT', data:{saved:true} })))
      setSavedLikes(await api('/wishlist'))
      setGuestLikes([]); store('tg-wishlist',[])
    } catch (err) { setAlert(err.message) }
  }
  async function logout() {
    try { await api('/auth/logout', {method:'POST', data:{}}); setUser(null); setTrips([]); setSavedLikes([]); if (trip?.id) setTrip(null); setModal(null); notify('Signed out') }
    catch (err) { setAlert(err.message) }
  }
  async function like(id) {
    const saved = !wishlist.includes(id)
    const update = source => saved ? [...new Set([...source,id])] : source.filter(value => value !== id)
    if (!user) { const updated = update(guestLikes); setGuestLikes(updated); store('tg-wishlist',updated) }
    else {
      try { await api('/wishlist/' + id,{method:'PUT',data:{saved}}); setSavedLikes(update) } catch (e) { setAlert(e.message); return }
    }
    notify(saved ? 'Saved to your wishlist' : 'Removed from your wishlist')
  }
  function startPlan(values, editingTrip = null) {
    setEditing(editingTrip); setSeed(values || {}); setFormKey(key => key + 1); setDetail(null); navigate('planner')
  }
  function generated(plan) {
    const existingTools = editing?.tools
    const plannedDays = plan.itinerary.days.length
    if (existingTools && [...(existingTools.bookings || []), ...(existingTools.backups || [])].some(entry => entry.day > plannedDays)) {
      setEditing(null)
      setTrip(editing)
      navigate('itinerary')
      notify('Move or remove bookings and backup plans on the days you’re cutting before shortening this trip.')
      return
    }
    setTrip(editing ? { ...editing, input: plan.input, itinerary: plan.itinerary } : plan)
    setEditing(null); setSeed({}); setFormKey(key => key + 1); navigate('itinerary')
  }
  async function openTrip(saved) {
    try { setTrip(await api('/trips/' + saved.id)); navigate('itinerary') } catch (err) { setAlert(err.message) }
  }
  async function save() {
    if (!trip || trip.readOnly || saving) return
    if (!user) { signIn(); return }
    setSaving(true); setAlert('')
    try {
      const {input,itinerary,actual,journal,tools} = trip
      const payload = { input, itinerary, actual, journal, ...(tools ? {tools} : {}) }
      const saved = trip.id ? await api('/trips/' + trip.id,{ method:'PATCH', data:{ rev:trip.rev, trip:payload } }) : await api('/trips',{ method:'POST', data:payload })
      setTrip(saved); setTrips(list => [saved, ...list.filter(t => t.id !== saved.id)]); notify('Trip saved')
    } catch(err) { setAlert(err.message) } finally { setSaving(false) }
  }
  async function removeTrip(id) {
    try { await api('/trips/' + id,{ method:'DELETE' }); setTrips(list => list.filter(t => t.id !== id)); if (trip?.id === id) setTrip(null); notify('Trip deleted') } catch(err) { setAlert(err.message) }
  }
  async function acceptInvite() {
    if (!user) { signIn(); return }
    setInviteBusy(true)
    try {
      const {id} = await api('/invites',{ method:'POST',data:{token:invite} })
      setTrips(await api('/trips')); setInvite(null)
      const url = new URL(location.href); url.searchParams.delete('invite'); history.replaceState(null,'',url)
      await openTrip({id}); notify('Invitation accepted')
    } catch (e) { setAlert(e.message) } finally { setInviteBusy(false) }
  }
  const goAssistant = () => setAssistant(true)
  return <MotionConfig reducedMotion="user"><a className="skip-link" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to content</a><Header page={page} dark={dark} setDark={setDark} user={user} signIn={signIn} openProfile={() => setModal('profile')}/>
    <main id="main" tabIndex={-1}>
      {alert && <div className="shell system-alert"><ErrorMessage error={alert}/><button className="icon-button" aria-label="Dismiss error" onClick={() => setAlert('')}><X size={17}/></button></div>}
      {invite && <div className="shell invite-banner"><p>You’ve been invited to plan a trip.</p><button className="button primary" onClick={acceptInvite} disabled={inviteBusy || userLoading}>{user ? 'Accept invitation' : 'Sign in to accept'}</button></div>}
      {page === 'home' && <Explore startPlan={startPlan} wishlist={wishlist} like={like} open={setDetail} onAssistant={goAssistant}/>}
      {page === 'planner' && <PlannerForm key={formKey} seed={seed} user={user} ai={config.ai} generate={generated}/>}
      <Suspense fallback={<p className="shell content-page">Loading dashboard…</p>}>{page === 'trips' && <Trips trips={trips} user={user} wishlist={wishlist} like={like} openDestination={setDetail} openTrip={openTrip} signIn={signIn} removeTrip={removeTrip} loading={loading || userLoading}/>}
      {page === 'budget' && <Budget trip={trip} setTrip={setTrip} save={save} busy={saving}/>}</Suspense>
      {page === 'itinerary' && (trip ? <><Itinerary key={(trip.id || '') + trip.input.start + trip.input.destination} trip={trip} openEdit={() => startPlan(trip.input,trip)} user={user} setTrip={setTrip} config={config} save={save} sharing={saving} openShare={() => setModal('share')} openAssistant={goAssistant}/>{!trip.readOnly && <Suspense fallback={null}><TripTools trip={trip} setTrip={setTrip} editable save={save} busy={saving}/></Suspense>}</> : <div className="shell content-page"><Empty icon={Compass} title="Start planning your next trip" text="Create an itinerary or open one from My Trips."><a href="#planner" className="button primary">Open trip planner</a></Empty></div>)}
    </main>
    <footer className="footer"><div className="shell"><Brand/><nav aria-label="Footer navigation"><a href="#home">Explore</a><a href="#planner">Trip planner</a><a href="#budget">Budget</a></nav></div></footer>
    {detail && <DestinationDetail key={detail.id} place={detail} close={() => setDetail(null)} startPlan={startPlan} wishlist={wishlist} like={like} user={user} signIn={signIn} config={config}/>}
    {modal === 'auth' && <Modal title={register ? 'Create your account' : 'Welcome back'} onClose={() => setModal(null)}><Auth register={register} setRegister={setRegister} finish={authenticate} google={config.google} invite={invite} initialError={initialAuth === 'existing' ? 'Use your original email and password to sign in.' : initialAuth ? 'Google sign-in could not be completed.' : ''}/></Modal>}
    {modal === 'profile' && user && <Modal title="Travel profile" onClose={() => setModal(null)}><Profile user={user} finish={person => { setUser(person); setModal(null); notify('Profile saved') }} logout={logout} styles={styles}/></Modal>}
    {modal === 'share' && trip && <ShareTrip trip={trip} config={config} notify={notify} close={() => setModal(null)}/>}
    <div className="travel-dock"><WorldPreview assistantOpen={assistant}/><Assistant open={assistant} setOpen={setAssistant} trip={trip} config={config}/></div><Toast message={message}/>
  </MotionConfig>
}

createRoot(document.getElementById('root')).render(<App/>)

