import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ExternalLink, MapPin, Navigation } from 'lucide-react'
import { api, ErrorMessage } from './ui.jsx'
import { mapLink } from './destinations.js'

const kinds = ['All', 'Attraction', 'Restaurant', 'Hotel']
const defaultCenter = [20, 0]

export function TripMap({ stops, center = defaultCenter, config }) {
  const [kind, setKind] = useState('All')
  const [mode, setMode] = useState('walking')
  const [route, setRoute] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [tileError, setTileError] = useState(false)
  const target = useRef(null)
  const map = useRef(null)
  const markers = useRef([])
  const routeController = useRef(null)
  const displayed = useMemo(() => stops.filter(p => kind === 'All' || p.kind === kind), [stops, kind])
  useEffect(() => {
    setTileError(false)
    const instance = L.map(target.current, { scrollWheelZoom: false }).setView(center, stops.length ? 12 : 2)
    map.current = instance
    const layer = config.mapbox
      ? L.tileLayer('https://api.mapbox.com/styles/v1/mapbox/outdoors-v12/tiles/256/{z}/{x}/{y}?access_token=' + encodeURIComponent(config.mapbox), { attribution: '© <a href="https://www.mapbox.com/about/maps/">Mapbox</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' })
      : L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
    let misses = 0
    layer.on('tileerror', () => { if (++misses === 3) setTileError(true) })
    layer.on('tileload', () => { misses = 0; setTileError(false) })
    layer.addTo(instance)
    const observer = new ResizeObserver(() => instance.invalidateSize())
    observer.observe(target.current)
    return () => { observer.disconnect(); map.current = null; instance.remove() }
  }, [config.mapbox])
  useEffect(() => {
    if (!map.current) return
    const layers = L.layerGroup().addTo(map.current)
    markers.current = displayed.map((p, i) => {
      const node = document.createElement('div')
      const strong = document.createElement('strong')
      strong.textContent = p.name
      node.append(strong, document.createElement('br'), document.createTextNode(p.kind))
      const icon = L.divIcon({ className: 'stop-marker ' + p.kind.toLowerCase(), html: String(i + 1), iconSize: [28, 28], iconAnchor: [14, 14] })
      return L.marker([p.lat, p.lon], { icon, title: p.name, alt: p.name }).addTo(layers).bindPopup(node)
    })
    if (route?.geometry) L.geoJSON(route.geometry, { style: { color: '#176bf5', weight: 5 } }).addTo(layers)
    const bounds = displayed.map(p => [p.lat, p.lon])
    if (route?.geometry?.coordinates) bounds.push(...route.geometry.coordinates.map(([lon, lat]) => [lat, lon]))
    if (bounds.length) map.current.fitBounds(bounds, { maxZoom: 14, padding: [35,35] })
    else map.current.setView(center, center === defaultCenter ? 2 : 12)
    return () => layers.remove()
  }, [displayed, route, center, config.mapbox])
  useEffect(() => () => routeController.current?.abort(), [])
  useEffect(() => {
    routeController.current?.abort()
    setRoute(null); setError(''); setBusy(false)
  }, [displayed, mode])
  async function walkingRoute() {
    const controller = new AbortController()
    routeController.current?.abort()
    routeController.current = controller
    setBusy(true); setError(''); setRoute(null)
    try { setRoute(await api('/route', { method: 'POST', data: { mode, stops: displayed.map(({ lat, lon }) => ({ lat, lon })) }, signal: controller.signal })) }
    catch (err) { if (err.name !== 'AbortError') setError(err.message) }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }
  const directions = displayed.length > 1 ? 'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', origin: displayed[0].lat + ',' + displayed[0].lon, destination: displayed.at(-1).lat + ',' + displayed.at(-1).lon, waypoints: displayed.slice(1,-1).map(p => p.lat + ',' + p.lon).join('|'), travelmode: mode === 'cycling' ? 'bicycling' : mode }) : null
  return <div className="map-module">
    <div className="map-filters">{kinds.map(value => <button key={value} className={'chip ' + (kind === value ? 'active' : '')} aria-pressed={kind === value} onClick={() => setKind(value)}>{value === 'All' ? 'All stops' : value + (value === 'Attraction' || value === 'Hotel' || value === 'Restaurant' ? 's' : '')}</button>)}</div>
    <div ref={target} className="map-view" aria-label="Interactive map of travel stops"/>
    {tileError && <p className="subtle">Map tiles are unavailable. You can still open any stop in Google Maps.</p>}
    {!displayed.length && <p className="subtle">No mapped stops for this selection.</p>}
    {displayed.length > 0 && <ul className="stop-list">{displayed.map((p, i) => <li key={p.name + i}><button className="text-button" onClick={() => { map.current?.setView([p.lat, p.lon], 15); markers.current[i]?.openPopup() }}><MapPin size={15}/>{p.name}</button><span>{p.kind}</span><a href={mapLink(p.lat + ',' + p.lon)} target="_blank" rel="noreferrer" aria-label={'Open ' + p.name + ' in Google Maps'}><ExternalLink size={15}/></a></li>)}</ul>}
    {directions && <div className="button-row"><select aria-label="Travel mode" value={mode} onChange={e => setMode(e.target.value)}><option value="walking">Walking</option><option value="cycling">Cycling</option><option value="driving">Driving</option></select>{config.mapbox && <button className="button secondary" onClick={walkingRoute} disabled={busy}><Navigation size={16}/>{busy ? 'Finding route…' : 'Show route'}</button>}<a className="button secondary" href={directions} target="_blank" rel="noreferrer">Open directions <ExternalLink size={15}/></a></div>}
    {route && <p className="subtle">{(route.distance / 1000).toFixed(1)} km · {Math.max(1, Math.round(route.duration / 60))} min estimated by Mapbox</p>}
    <ErrorMessage error={error}/>
  </div>
}

