import { dayCount, destinations } from '../src/destinations.js'

const roundMoney = n => Math.round(n * 100) / 100
const dateOffset = (start, i) => new Date(Date.parse(start) + i * 86400000).toISOString().slice(0, 10)
const knownPlace = city => destinations.find(d => city.toLowerCase() === d.name.toLowerCase() || city.toLowerCase().startsWith(d.name.toLowerCase() + ','))
const estimateLabel = (value, unit) => value === undefined ? 'not entered' : value + unit

export function addArrivalEstimate(input, plan) {
  if (!input.arrival || (input.arrival.cost === undefined && input.arrival.hours === undefined)) return plan
  return {
    ...plan,
    estimated: { ...plan.estimated, Transport: roundMoney(plan.estimated.Transport + (input.arrival.cost ?? 0)) },
    tips: 'Includes any entered arrival fare. Return/onward travel and missing fares are not included.',
    route: { cities: [], fullDays: Math.max(0, dayCount(input.start, input.end) - 2), legs: [
      { from: input.origin, to: input.destination, date: input.start, estimate: input.arrival }
    ] }
  }
}

export function buildRoutePlan(input, localGuide) {
  const { start, end, stops, travelers, origin } = input
  const count = dayCount(start, end)
  const cities = [], legs = [], days = []
  const local = { Hotel: 0, Food: 0, Transport: 0, Activities: 0 }
  const transferTotal = stops.reduce((n, stop) => n + (stop.transfer?.cost ?? 0), 0)
  const unknownCityAllowance = Math.max(0, input.budget - transferTotal) / (count - 1)
  for (const [i, stop] of stops.entries()) {
    const { city, nights, transfer = {} } = stop
    const from = i ? stops[i - 1].city : origin
    const checkin = dateOffset(start, days.length), checkout = dateOffset(checkin, nights)
    cities.push({ city, nights, checkin, checkout })
    legs.push({ from, to: city, date: checkin, estimate: transfer })
    const guide = localGuide({ ...input, origin: from, destination: city, start: checkin, end: checkout })
    const place = knownPlace(city)
    const allowance = place ? place.cost * travelers * nights : unknownCityAllowance * nights
    local.Hotel += allowance * 0.39
    local.Food += allowance * 0.25
    local.Transport += allowance * 0.2
    local.Activities += allowance * 0.16
    const first = guide.days[0], steady = guide.days[1] || first
    days.push({
      ...first, title: i ? 'Transfer to ' + city : 'Arrive in ' + city,
      morning: 'Travel from ' + from + ' to ' + city + '. Planned time: ' + estimateLabel(transfer.hours, ' hours') + '. Verify the route and timing before booking.',
      afternoon: 'Allow time for transfer and check-in. Explore nearby only if time permits.',
      evening: first.evening, city, kind: i ? 'transfer' : 'arrival'
    })
    for (let d = 1; d < nights; d++) {
      const suggested = guide.days[d]
      const plan = suggested?.title.startsWith('A full day') || suggested?.title.startsWith('An open day') ? suggested : steady
      days.push({ ...plan, city, kind: 'stay' })
    }
  }
  const last = stops.at(-1).city
  days.push({
    title: 'Departure from ' + last, morning: 'Check out and allow extra time to reach your departure point.',
    afternoon: 'Keep this slot open for your return or onward journey.',
    evening: 'Confirm onward travel directly with your operator.', stops: [], city: last, kind: 'departure'
  })
  return {
    source: 'guide',
    days: days.map(day => ({ ...day, title: day.title.slice(0, 100) })),
    route: { cities, legs, fullDays: days.filter(day => day.kind === 'stay').length },
    estimated: { ...Object.fromEntries(Object.entries(local).map(([k,v]) => [k, roundMoney(v)])), Transport: roundMoney(local.Transport + transferTotal) },
    season: 'Check seasonal conditions for each city and your transfer routes.',
    transport: 'Transfer durations and fares are your estimates, not live schedules or quotes. Confirm routes and timing directly before booking.',
    stay: 'Use each city’s check-in and check-out dates to compare stays near transit.',
    tips: 'Local costs use guide allowances for listed destinations and your remaining budget as a planning placeholder elsewhere. Entered arrival and transfer fares are included; missing fares and return/onward travel are excluded.'
  }
}
