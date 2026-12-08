import { useEffect, useId, useRef, useState } from 'react'
import { ArrowUpRight, Globe2, MapPin, RotateCcw, Search, X } from 'lucide-react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import atlas from './world-countries.json'
import { findCountries, palette } from './worldAtlas.js'
import { destinations } from './destinations.js'

const worldBounds = [[-90, -180], [90, 180]]
const ordered = [...atlas.features].sort((a,b) => a.properties.labelZoom-b.properties.labelZoom || a.properties.rank-b.properties.rank)
const oceans = [
  ['PACIFIC OCEAN', 4, -143], ['ATLANTIC OCEAN', 0, -34], ['INDIAN OCEAN', -29, 80], ['ARCTIC OCEAN', 83, 0],
]
const makePin = () => L.divIcon({ className:'world-pin', html:'<span></span>', iconSize:[18,18], iconAnchor:[9,9] })
const getColor = props => props.id === 'ATA' ? '#e7eff4' : palette[(Math.max(props.color || 1, 1)-1) % palette.length]

export default function WorldExplorer({ close }) {
  const dialogRef = useRef(null)
  const canvasRef = useRef(null)
  const actions = useRef(null)
  const headingId = useId()
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [selection, setSelection] = useState('')
  const [searchOpen,setSearchOpen] = useState(false)
  const suggestions = findCountries(ordered, query)

  useEffect(() => {
    const dialog = dialogRef.current
    const canvas = canvasRef.current
    const previous = document.body.style.overflow
    const trigger = document.activeElement
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    // Use local political boundaries at every zoom. No raster tiles, account, or network lookup.
    const map = L.map(canvas, { crs:L.CRS.EPSG4326, zoomSnap:0.25, zoomDelta:0.75, minZoom:-3, maxZoom:7.5,
      maxBounds:[[-98,-200],[98,200]], maxBoundsViscosity:.85, attributionControl:true })
    let homeZoom
    function reset() {
      map.closePopup()
      map.fitBounds(worldBounds, { padding:[10,10], animate:false })
      homeZoom = map.getZoom()
    }
    reset()
    const countryLayers = new Map()
    const pins = new Map()
    const style = props => ({ color:'#51677d', weight:.7, opacity:.65, fillColor:getColor(props), fillOpacity:1 })
    const popupContent = (name, detail) => {
      const container = document.createElement('div')
      const title = document.createElement('strong')
      title.textContent = name
      const subtitle = document.createElement('small')
      subtitle.textContent = detail
      container.append(title, subtitle)
      return container
    }
    for (let lat = -60; lat <= 60; lat += 30) L.polyline([[lat,-180],[lat,180]], { color:'#3d7894', weight:1, opacity:.24, interactive:false }).addTo(map)
    for (let lon = -180; lon <= 180; lon += 30) L.polyline([[-90,lon],[90,lon]], { color:'#3d7894', weight:1, opacity:.24, interactive:false }).addTo(map)
    let selectedLayer
    function select(layer) {
      if (selectedLayer) selectedLayer.setStyle(style(selectedLayer.feature.properties))
      selectedLayer = layer
      if (layer) layer.setStyle({ ...style(layer.feature.properties), color:'#233e64', weight:2.2, opacity:1 }).bringToFront()
    }
    L.geoJSON(atlas,{
      style:feature => style(feature.properties),
      onEachFeature:(feature,layer) => {
        const props = feature.properties
        countryLayers.set(props.id,layer)
        layer.bindPopup(popupContent(props.name,props.region), { className:'atlas-popup' })
        layer.on('click',() => { select(layer); setSelection(props.name); setSearchOpen(false) })
      }
    }).addTo(map)
    map.attributionControl.setPrefix(false)
    map.attributionControl.addAttribution('<a href="https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-0-countries-2/" target="_blank" rel="noopener noreferrer">Natural Earth</a>')
    for (const place of destinations) {
      const marker = L.marker([place.lat,place.lon], { icon:makePin(), title:place.name, alt:place.name, riseOnHover:true })
        .bindPopup(popupContent(place.name,place.country + ' · Featured destination'), {className:'atlas-popup'}).addTo(map)
      marker.on('click', () => { select(null); setSelection(place.name); setSearchOpen(false) })
      pins.set(place.id,marker)
    }
    const labels = L.layerGroup().addTo(map)
    function labelAt(name, position, className) {
      const span = document.createElement('span')
      span.textContent = name
      L.marker(position, { interactive:false, keyboard:false, zIndexOffset:-2000,
        icon:L.divIcon({ className, html:span, iconSize:[0,0], iconAnchor:[0,0] }) }).addTo(labels)
    }
    function renderLabels() {
      labels.clearLayers()
      const size = map.getSize()
      const zoom = map.getZoom() - homeZoom
      const used = []
      for (const feature of ordered) {
        const props = feature.properties
        if ((props.labelZoom || 4) > 2 + zoom * 1.1) continue
        const point = map.latLngToContainerPoint(props.center)
        const name = props.name.length > 19 && zoom < 2 ? props.short : props.name
        const width = name.length * 7.2 + 9
        const box = [point.x-width/2,point.y-9,point.x+width/2,point.y+9]
        if (box[0] < 5 || box[1] < 8 || box[2] > size.x-5 || box[3] > size.y-8 || used.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue
        used.push(box)
        labelAt(name,props.center,'atlas-country-label')
      }
      if (size.x > 590 && zoom <= 1) for (const [name,lat,lon] of oceans) labelAt(name,[lat,lon],'atlas-ocean-label')
    }
    actions.current = {
      reset() { select(null); setSelection(''); setQuery(''); setSearchOpen(false); reset(); renderLabels() },
      country(props) {
        const layer = countryLayers.get(props.id)
        if (!layer) return
        select(layer)
        const shift = props.labelZoom >= 4 ? 4.5 : props.labelZoom > 2.3 ? 3.8 : 2.5
        map.setView(props.center, Math.min(map.getMaxZoom(),homeZoom+shift), {animate:false})
        layer.openPopup(props.center)
        setSelection(props.name)
        setQuery(props.name)
        setSearchOpen(false)
      },
      pin(place) {
        select(null)
        map.setView([place.lat,place.lon],Math.min(map.getMaxZoom(),homeZoom+3.8),{animate:false})
        pins.get(place.id)?.openPopup()
        setSelection(place.name)
        setQuery('')
        setSearchOpen(false)
      }
    }
    map.on('moveend',renderLabels)
    const observer = new ResizeObserver(() => { map.invalidateSize({pan:false}); renderLabels() })
    observer.observe(canvas)
    renderLabels()
    return () => {
      observer.disconnect()
      actions.current = null
      map.remove()
      dialog.close()
      document.body.style.overflow = previous
      if (trigger?.isConnected && trigger !== canvas) trigger.focus({preventScroll:true})
    }
  }, [])
  return <dialog className="dialog world-dialog atlas-dialog" ref={dialogRef} aria-labelledby={headingId} onCancel={e => { e.preventDefault(); close() }} onClick={e => { if (e.target === dialogRef.current) close() }}>
    <div className="world-dialog-inner">
      <header className="world-dialog-header">
        <div><p className="world-dialog-kicker"><Globe2 size={15}/> TRIPGENIUS ATLAS</p><h2 id={headingId}>World map</h2><p className="subtle">Explore countries and territories. Click to see a name, or zoom in for more labels.</p></div>
        <button type="button" className="icon-button" autoFocus aria-label="Close world map" onClick={close}><X size={21}/></button>
      </header>
      <div className="atlas-toolbar">
        <form className="atlas-search" onSubmit={event => { event.preventDefault(); if (suggestions[0]) actions.current?.country(suggestions[0]); else setSearchOpen(true) }}>
          <label htmlFor={searchId} className="sr-only">Search countries</label>
          <Search size={17} aria-hidden="true"/>
          <input id={searchId} type="search" placeholder="Find a country…" autoComplete="off" value={query} onFocus={() => setSearchOpen(true)} onChange={e=>{setQuery(e.target.value);setSearchOpen(true)}}/>
          <button type="submit" className="button secondary">Find</button>
          {searchOpen && query.trim() && <div className="atlas-results" aria-label="Country search results">
            {suggestions.length ? suggestions.map(p=><button type="button" key={p.id} onClick={()=>actions.current?.country(p)}><strong>{p.name}</strong><small>{p.region}</small></button>) : <p role="status">No matching country.</p>}
          </div>}
        </form>
        <button type="button" className="button secondary atlas-reset" onClick={()=>actions.current?.reset()}><RotateCcw size={14}/> Reset view</button>
      </div>
      <div className="world-map-pane"><div ref={canvasRef} className="world-map-canvas" role="region" aria-label="Interactive political world map"/></div>
      <div className="atlas-map-note"><span>Drag to pan · Scroll or pinch to zoom</span><span role="status">{selection ? 'Showing ' + selection : 'World overview'}</span></div>
      <section aria-label="Destination map links" className="world-links">
        {destinations.map(place => <a key={place.id} href={'#map-'+place.id} onClick={event=>{event.preventDefault(); actions.current?.pin(place)}}><MapPin size={13} aria-hidden="true"/>{place.name}<ArrowUpRight size={13} aria-hidden="true"/></a>)}
      </section>
      <p className="atlas-boundary-note">Boundaries are generalized and shown for reference, not as a statement on sovereignty.</p>
    </div>
  </dialog>
}
