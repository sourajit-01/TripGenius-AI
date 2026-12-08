import { dayCount } from './destinations.js'

export function comparisonMetrics({ input, itinerary }) {
  const legs = itinerary.route?.legs ?? []
  const withHours = legs.filter(l => l.estimate.hours !== undefined)
  const hours = withHours.reduce((sum, l) => sum + l.estimate.hours, 0)
  return {
    hours: withHours.length ? Math.round(hours * 100) / 100 : null,
    hoursEntered: withHours.length,
    legCount: legs.length,
    hasMissingFare: !legs.length || legs.some(l => l.estimate.cost === undefined),
    fullDays: itinerary.route?.fullDays ?? Math.max(0, dayCount(input.start, input.end) - 2),
    estimated: Object.values(itinerary.estimated).reduce((a,b) => a+b,0)
  }
}
