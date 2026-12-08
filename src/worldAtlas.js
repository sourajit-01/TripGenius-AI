const aliases = {
  USA: 'USA US United States of America America', GBR: 'UK Great Britain Britain United Kingdom',
  IND: 'Bharat Hindustan', ARE: 'UAE Emirates', TUR: 'Turkey Turkiye Türkiye',
  CZE: 'Czech Republic', KOR: 'South Korea Republic of Korea', PRK: 'North Korea DPRK',
}
export const palette = ['#88cce1','#f5b2a8','#adc98b','#f1ca76','#cab8e9','#77cdb5','#efadd0','#b3c0f6','#efa977','#a3d4a9','#e2c29f','#82d5d2','#e2b5e2']
const normalize = value => value.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim()
export function findCountries(features, query, limit = 6) {
  const key = normalize(query)
  if (!key) return []
  return features.map(({properties}) => {
    const terms = [properties.name,properties.short,properties.id,aliases[properties.id] || ''].map(normalize)
    const rank = terms.some(t => t === key || t.split(' ').includes(key)) ? 0 : terms.some(t => t.startsWith(key)) ? 1 : terms.some(t => t.includes(key)) ? 2 : 3
    return { properties, rank }
  }).filter(entry => entry.rank < 3).sort((a,b) => a.rank-b.rank || a.properties.name.localeCompare(b.properties.name)).slice(0,limit).map(e => e.properties)
}
