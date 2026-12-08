import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Compass, Heart, LogOut, MapPin, Menu, Moon, Plane, Search, Sparkles, Sun, UserRound, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { categories, usd } from './destinations.js'

export const icons = { 'All destinations': Compass }
export async function api(path, options = {}) {
  const { method = 'GET', data, signal } = options
  let response
  try {
    response = await fetch('/api' + path, { method, signal, ...(data !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) })
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error('Could not reach TripGenius. Check your connection and retry.')
  }
  const body = await response.json().catch(() => null)
  if (!response.ok || body === null) throw Object.assign(new Error(body?.error || 'Something interrupted the request. Please retry.'), { status: response.status })
  return body
}
export function Brand() {
  return <a href="#home" className="brand" aria-label="TripGenius AI home"><span className="brand-mark"><Plane size={20} strokeWidth={2.5} /></span><span>TripGenius<span className="brand-ai"> AI</span></span></a>
}
export function Header({ page, dark, setDark, user, signIn, openProfile }) {
  const [menu, setMenu] = useState(false)
  const links = [['home', 'Explore'], ['planner', 'AI Trip Planner'], ['trips', 'My Trips'], ['budget', 'Budget']]
  return <header className="header"><div className="shell header-row">
    <Brand />
    <nav aria-label="Main navigation" className={menu ? 'nav open' : 'nav'}>{links.map(([key, label]) => <a key={key} href={'#' + key} aria-current={page === key ? 'page' : undefined} onClick={() => setMenu(false)}>{label}</a>)}</nav>
    <div className="header-actions">
      <button className="icon-button theme-toggle" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19}/> : <Moon size={19}/>}</button>
      <button className="button sign-button" onClick={user ? openProfile : signIn}><UserRound size={16}/><span>{user ? user.name.split(' ')[0] : 'Sign in'}</span></button>
      <button className="icon-button mobile-menu" aria-label="Toggle navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={20}/> : <Menu size={20}/>}</button>
    </div>
  </div></header>
}
export function Modal({ title, onClose, children, wide }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      dialog.close()
      document.body.style.overflow = previous
    }
  }, [])
  return <dialog className={'dialog ' + (wide ? 'wide' : '')} ref={ref} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }}>
    <div className="dialog-inner"><div className="dialog-title"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20}/></button></div>{children}</div>
  </dialog>
}
export function Field({ label, children }) { return <label className="field"><span>{label}</span>{children}</label> }
export function ErrorMessage({ error }) { return error ? <p className="error" role="alert">{error}</p> : null }
export function Empty({ icon: Icon = Compass, title, text, children }) {
  return <div className="empty"><span className="empty-icon"><Icon size={25}/></span><h3>{title}</h3><p>{text}</p>{children}</div>
}
export function SectionTitle({ kicker, title, text, children }) {
  return <div className="section-heading"><div>{kicker && <div className="eyebrow"><span/>{kicker}</div>}<h1>{title}</h1>{text && <p>{text}</p>}</div>{children}</div>
}
export function DestinationCard({ place, saved, like, open }) {
  return <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="destination-card">
    <div className="card-image">
      <button className="image-button" onClick={() => open(place)} aria-label={'Explore ' + place.name}><img src={'/images/' + place.id + '.jpg'} alt={place.name + ' landscape'} loading="lazy" width="512" height="341"/></button>
      {place.badge && <span className={'card-badge ' + (place.badge === 'Trending' ? 'trending' : '')}>{place.badge === 'Trending' && <Sparkles size={13}/>} {place.badge}</span>}
      <button aria-label={(saved ? 'Remove ' : 'Save ') + place.name + (saved ? ' from wishlist' : ' to wishlist')} aria-pressed={saved} className={'save-heart ' + (saved ? 'saved' : '')} onClick={() => like(place.id)}><Heart size={19} fill={saved ? 'currentColor' : 'none'} /></button>
    </div>
    <div className="card-body"><p className="card-location"><MapPin size={13}/>{place.country}</p><h3><button onClick={() => open(place)}>{place.name}</button></h3><p className="card-description">{place.description}</p>
    <div className="card-bottom"><span><strong>{usd(place.cost)}</strong> <span>/ day · est.</span></span><button className="card-link" aria-label={'See ' + place.name + ' details'} onClick={() => open(place)}><ArrowUpRight size={17}/></button></div></div>
  </motion.article>
}

export function Auth({ register, setRegister, finish, google, invite, initialError }) {
  const [error, setError] = useState(initialError || '')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    try { finish(await api('/auth/' + (register ? 'register' : 'login'), { method: 'POST', data: Object.fromEntries(new FormData(e.currentTarget)) })) }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <><p className="subtle">{register ? 'Save favorite places and pick up your plans on any device.' : 'Access your saved trips, wishlist, and travel profile.'}</p>
    {google && <a href={'/api/auth/google' + (invite ? '?invite=' + encodeURIComponent(invite) : '')} className="button secondary google"><span className="google-g">G</span>Continue with Google</a>}
    <form className="form-stack" onSubmit={submit}>
      {register && <Field label="Name"><input name="name" autoComplete="name" minLength={2} maxLength={70} required /></Field>}
      <Field label="Email"><input type="email" name="email" autoComplete="email" maxLength={254} required /></Field>
      <Field label="Password"><input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={128} required /></Field>
      <ErrorMessage error={error}/><button className="button primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button>
    </form>
    <p className="auth-switch">{register ? 'Already have an account?' : 'New to TripGenius?'} <button className="text-button" onClick={() => { setError(''); setRegister(!register) }}>{register ? 'Sign in' : 'Create an account'}</button></p>
  </>
}
export function Profile({ user, finish, logout, styles }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('')
    const form = new FormData(e.currentTarget)
    try { finish(await api('/auth/me', { method: 'PATCH', data: { ...Object.fromEntries(form), emailNotifications: form.has('emailNotifications') } })) }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }
  return <form className="form-stack" onSubmit={submit}>
    <p className="subtle">{user.email}</p>
    <Field label="Display name"><input name="name" defaultValue={user.name} required minLength={2} maxLength={70}/></Field>
    <Field label="Home city"><input name="home" placeholder="e.g. Mumbai" defaultValue={user.preferences.home || ''} maxLength={100}/></Field>
    <Field label="Travel style"><select name="style" defaultValue={user.preferences.style || 'Any style'}>{styles.map(s => <option key={s}>{s}</option>)}</select></Field>
    <label className="checkbox"><input name="emailNotifications" type="checkbox" defaultChecked={user.preferences.emailNotifications !== false}/> Email me trip invitations</label>
    <ErrorMessage error={error}/><div className="button-row"><button className="button primary" disabled={busy}><Check size={17}/> Save profile</button><button className="button secondary" type="button" onClick={logout}><LogOut size={17}/> Sign out</button></div>
  </form>
}
export function FilterInput({ value, onChange }) {
  return <label className="filter-search"><Search size={17}/><input value={value} aria-label="Search destinations by city or country" placeholder="Search destinations" onChange={e => onChange(e.target.value)} />{value && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => onChange('')}><X size={16}/></button>}</label>
}
export function Toast({ message }) {
  return <AnimatePresence>{message && <motion.div className="toast" role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><Check size={17}/>{message}</motion.div>}</AnimatePresence>
}

