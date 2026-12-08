import { z } from 'zod'
import { bookingTypes, maxExpenseMinor } from '../src/tripToolsData.js'

const text = max => z.string().trim().min(1).max(max)
const optionalText = max => z.string().trim().max(max).default('')
const id = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/)
const day = z.number().int().min(1).max(14)
const uniqueIds = rows => new Set(rows.map(row => row.id)).size === rows.length

export const tripToolsSchema = z.object({
  bookings: z.array(z.object({ id, day, type: z.enum(bookingTypes), name: text(120), address: optionalText(240), reference: optionalText(120), notes: optionalText(500) })).max(60).refine(uniqueIds, 'Duplicate booking ID').default([]),
  people: z.array(z.object({ id, name: text(80) })).max(30).refine(uniqueIds, 'Duplicate traveler ID').default([]),
  expenses: z.array(z.object({ id, name: text(120), amountMinor: z.number().int().min(1).max(maxExpenseMinor), payer: id, participants: z.array(id).min(1).max(30) })).max(100).refine(uniqueIds, 'Duplicate expense ID').default([]),
  backups: z.array(z.object({ id, day, title: text(100), morning: text(400), afternoon: text(400), evening: text(400), active: z.boolean().default(false) })).max(56).refine(uniqueIds, 'Duplicate backup ID').default([])
}).superRefine(({ people, expenses, backups }, ctx) => {
  const allowed = new Set(people.map(person => person.id))
  for (const [i, entry] of expenses.entries()) {
    if (!allowed.has(entry.payer) || entry.participants.some(id => !allowed.has(id)) || new Set(entry.participants).size !== entry.participants.length) {
      ctx.addIssue({ code: 'custom', path: ['expenses', i], message: 'Each expense needs a known payer and distinct known participants.' })
    }
  }
  const active = backups.filter(plan => plan.active)
  if (new Set(active.map(plan => plan.day)).size !== active.length) ctx.addIssue({ code: 'custom', path: ['backups'], message: 'Choose only one active backup per day.' })
})
