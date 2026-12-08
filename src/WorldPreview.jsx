import React, { lazy, Suspense, useState } from 'react'
import { Globe2, Maximize2 } from 'lucide-react'

const WorldExplorer = lazy(() => import('./WorldExplorer.jsx'))

// Hand-drawn continent silhouettes for a decorative, schematic world preview.
const continents = [
  'M8 31 22 23 38 24 46 18 83 19 95 25 82 32 81 39 72 44 66 57 60 57 60 64 52 65 46 58 36 55 28 45 19 44 12 37Z',
  'M54 66 63 67 69 71 69 77 80 78 89 82 103 87 102 96 94 106 91 117 83 125 80 136 72 136 71 125 67 112 68 100 60 90 58 79Z',
  'M84 15 94 10 114 12 120 17 110 28 100 35 93 32 94 24Z',
  'M116 44 121 39 128 43 135 36 139 24 145 22 149 28 146 34 149 39 157 33 161 23 179 20 187 16 204 17 215 23 229 22 244 28 255 36 245 42 233 42 230 51 220 57 219 65 208 69 202 82 196 78 192 67 185 66 181 77 172 69 167 58 157 55 152 63 143 57 137 54 130 56 119 52Z',
  'M119 57 128 54 137 55 147 59 152 68 158 75 151 86 147 97 140 108 131 105 127 90 123 84 115 83 110 74 113 64Z',
  'M153 98 158 92 159 101 154 109 151 106Z',
  'M207 83 215 88 218 93 214 94 210 90 205 88 199 87 198 83Z M221 94 232 96 238 100 232 103 223 100Z',
  'M219 104 227 103 232 110 242 110 248 120 244 129 234 134 224 127 215 129 206 125 208 112Z M254 129 258 126 256 133 251 139 248 137Z',
]
const marks = [[39, 46], [78, 103], [141, 46], [154, 79], [184, 66], [221, 55], [234, 118]]

export function WorldPreview({ assistantOpen }) {
  const [open, setOpen] = useState(false)
  if (assistantOpen) return null
  return <aside className="world-preview" aria-label="World map preview">
    <button className="world-toggle" type="button" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
      <span className="world-toggle-label"><Globe2 size={16} aria-hidden="true"/> <span>World map</span><Maximize2 size={13} aria-hidden="true"/></span>
      <span className="world-preview-art" aria-hidden="true">
        <svg viewBox="0 0 264 146" focusable="false">
          <path className="world-grid" d="M16 31H248M7 59H257M7 88H257M16 116H248M66 9Q30 73 66 137M103 8Q88 73 103 138M132 7V139M161 8Q176 73 161 138M198 9Q234 73 198 137"/>
          <g className="world-land">{continents.map(d => <path key={d} d={d}/>)}</g>
          <g className="world-marks">{marks.map(([x,y]) => <g key={x}><circle cx={x} cy={y} r="5"/><circle cx={x} cy={y} r="2.6"/></g>)}</g>
        </svg>
      </span>
    </button>
    {open && <Suspense fallback={<span role="status" className="sr-only">Loading world map…</span>}><WorldExplorer close={() => setOpen(false)}/></Suspense>}
  </aside>
}
