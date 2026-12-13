import { describe, expect, it } from 'vitest'
import { parseDate, searchHelp, understand } from './assistant'

describe('assistant: understanding', () => {
  it.each([
    ['I want to sign up as a vendor', 'vendor_signup'], ['register as organiser', 'organizer_signup'], ['account kaise banaye', 'account'],
    ['how do I join as a seller', 'vendor_signup'], ['I want to create an event', 'create_event'], ['event banana hai', 'create_event'],
    ['stall chahiye pune mein', 'find_stall'], ['book a stall this weekend', 'find_stall'], ['what is the status of my request', 'status'],
    ['booking kaha tak pahuchi, kya hua', 'status'], ['paise wapas chahiye', 'refund'], ['how to pay by UPI', 'pay'],
    ['I have a complaint', 'issue'], ['can I talk to a real person', 'human'], ['hi', 'hello'], ['thanks', 'thanks'],
  ])('%s → %s', (text, intent) => expect(understand(text)).toBe(intent))
  it('greeting plus a task goes to the task', () => expect(understand('hi I want to book a stall in Mumbai')).toBe('find_stall'))
  it('plain questions fall through to Help', () => expect(understand('what is an allocation hold')).toBeNull())
})

describe('assistant: help search', () => {
  const items = [{ id: 'pay', q: 'How do I pay?', words: 'upi utr payment', group: 'Booking a stall' }, { id: 'refund-who', q: 'Who handles refunds?', words: 'cancel money back', group: 'Refunds' }, { id: 'hold', q: 'What does on hold mean?', words: 'allocation proposal', group: 'Booking a stall' }]
  it('ranks the matching answer first', () => expect(searchHelp('who gives refunds?', items)[0]?.id).toBe('refund-who'))
  it('uses extra words', () => expect(searchHelp('what is an allocation hold', items)[0]?.id).toBe('hold'))
  it('returns nothing for noise', () => expect(searchHelp('the a is', items)).toEqual([]))
})

describe('assistant: dates', () => {
  const now = new Date('2026-12-13T10:00:00Z')
  it.each([['20 Dec', '2026-12-20'], ['20th december', '2026-12-20'], ['5 jan', '2027-01-05'], ['20/12', '2026-12-20'], ['2026-12-31', '2026-12-31'], ['tomorrow', '2026-12-14'], ['kal', '2026-12-14'], ['31/02', null], ['someday', null]])('%s → %s', (t, d) => expect(parseDate(t, now)).toBe(d))
})
