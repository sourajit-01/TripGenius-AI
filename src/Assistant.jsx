import React, { useEffect, useRef, useState } from 'react'
import { Send, Sparkles, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { api, ErrorMessage } from './ui.jsx'

const starters = ['Find a budget-friendly trip', 'Packing checklist', 'Ideas for 3 days in Kyoto']

export function Assistant({ open, setOpen, trip, config }) {
  const [messages, setMessages] = useState([])
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const log = useRef(null)
  const toggle = useRef(null)
  const input = useRef(null)
  const panel = useRef(null)
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [messages, busy, error, notice, open])
  function close() {
    setOpen(false)
    toggle.current?.focus()
  }
  function onKeyDown(event) {
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation()
    close()
  }
  useEffect(() => {
    if (open) (window.matchMedia('(pointer: fine)').matches ? input.current : panel.current)?.focus({ preventScroll: true })
    const viewport = window.visualViewport
    const dock = toggle.current?.closest('.travel-dock')
    if (!open || !viewport || !dock) return
    function fit() {
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
      dock.style.setProperty('--dock-keyboard-inset', viewport.scale > 1.05 ? '0px' : inset + 'px')
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
      dock.style.removeProperty('--dock-keyboard-inset')
    }
  }, [open])
  async function ask(query) {
    const text = query.trim()
    if (!text || busy) return
    setBusy(true); setError(''); setNotice(''); setValue('')
    const next = [...messages, { role: 'user', text }]
    setMessages(next)
    try { const answer = await api('/chat', { method:'POST', data: { messages: next.slice(-15).map(({role, text}) => ({role, text:text.slice(0,4500)})), ...(trip ? { trip: { input: trip.input, days: (trip.itinerary?.days ?? []).map(day => day.title) } } : {}) } }); setMessages([...next,{ role:'assistant', text:answer.text }]); setNotice(answer.notice || '') }
    catch (err) { setMessages(messages); setValue(text); setError(err.message) } finally { setBusy(false) }
  }
  return <div className="assistant" onKeyDown={onKeyDown}>
    <AnimatePresence>{open && <motion.section ref={panel} tabIndex={-1} id="assistant-panel" aria-label="Travel assistant" className="assistant-panel" initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} exit={{opacity:0,y:10}}>
      <div className="assistant-head"><div className="assistant-emblem"><Sparkles size={20}/></div><div><h2>Travel assistant</h2><span>{config?.ai ? 'Gemini available' : 'Destination guide mode'}{trip ? ' · Trip attached' : ''}</span></div><button className="icon-button" aria-label="Close assistant" onClick={close}><X size={21}/></button></div>
      <div className="assistant-log" ref={log} tabIndex={0} role="log" aria-label="Travel assistant conversation" aria-live="polite"><p className="assistant-bubble">Hi! I can help you find your next destination or work through the details of a trip.</p>
      {!messages.length && <div className="assistant-starters">{starters.map(item => <button key={item} type="button" className="chip" onClick={() => ask(item)}>{item}</button>)}</div>}
      {messages.map((item, i) => <p key={i} className={'assistant-bubble ' + item.role}><span className="sr-only">{item.role === 'user' ? 'You: ' : 'Travel assistant: '}</span>{item.text}</p>)}{busy && <p className="assistant-bubble" role="status">Thinking…</p>}{notice && <small className="subtle">{notice}</small>}<ErrorMessage error={error}/></div>
      <form className="assistant-form" onSubmit={e => { e.preventDefault(); ask(value) }}><input ref={input} aria-label="Message the travel assistant" value={value} onChange={e => setValue(e.target.value)} placeholder="Ask a travel question…" maxLength={1800}/><button className="button primary" disabled={!value.trim() || busy} aria-label="Send message"><Send size={17}/></button></form>
    </motion.section>}</AnimatePresence>
    <button ref={toggle} className="assistant-launch" onClick={() => setOpen(p => !p)} aria-expanded={open} aria-controls={open ? 'assistant-panel' : undefined}><span><Sparkles size={18}/></span>{open ? 'Close assistant' : 'Ask AI Assistant'}</button>
  </div>
}
