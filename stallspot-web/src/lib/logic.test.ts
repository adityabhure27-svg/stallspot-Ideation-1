import { describe, expect, it } from 'vitest'
import { checkImage, errorCode, friendlyError, slugify, storagePath, toMarker } from './api'
import { expandCodes } from './stalls'
import { ASSIST, BOOKING, label, money, when } from './labels'

describe('error mapping', () => {
  it('surfaces database business errors without the code', () => {
    expect(friendlyError({ message: 'SS409: That stall is already proposed or booked' })).toBe('That stall is already proposed or booked')
    expect(errorCode({ message: 'SS403: Admin only' })).toBe('SS403')
  })
  it('turns permission denials into plain language', () => {
    expect(friendlyError({ code: '42501', message: 'permission denied for table bookings' })).toBe('You don’t have permission to do that.')
    expect(friendlyError({ message: 'new row violates row-level security policy for table "event_stalls"' })).toMatch(/permission/)
  })
  it('explains network and auth failures', () => {
    expect(friendlyError(new TypeError('Failed to fetch'))).toMatch(/Can’t reach StallSpot/)
    expect(friendlyError({ message: 'Invalid login credentials' })).toBe('Email or password is incorrect.')
  })
})

describe('stall codes', () => {
  it('expands ranges and keeps padding', () => {
    expect(expandCodes('B-1..B-3')).toEqual(['B-1', 'B-2', 'B-3'])
    expect(expandCodes('C-01..C-03, X')).toEqual(['C-01', 'C-02', 'C-03', 'X'])
    expect(expandCodes('A1..3')).toEqual(['A1', 'A2', 'A3'])
  })
  it('dedupes and ignores blanks', () => {
    expect(expandCodes('A, A,, B\nB')).toEqual(['A', 'B'])
  })
  it('refuses absurd ranges', () => {
    expect(expandCodes('Z1..Z9999')).toEqual([])
  })
})

describe('layout markers', () => {
  it('normalizes clicks to 0..1 with 5 decimals', () => {
    expect(toMarker(50, 25, 200, 100)).toEqual({ x: 0.25, y: 0.25 })
    expect(toMarker(-10, 500, 200, 100)).toEqual({ x: 0, y: 1 })
    expect(toMarker(1, 1, 3, 3)).toEqual({ x: 0.33333, y: 0.33333 })
  })
})

describe('uploads', () => {
  it('keeps the owning folder first so storage policies can check it', () => {
    const p = storagePath('booking-123', { name: 'Payment Proof.PNG' })
    expect(p.startsWith('booking-123/')).toBe(true)
    expect(p.endsWith('.png')).toBe(true)
    expect(storagePath('ev', { name: 'x.jpg' }, 'user').split('/').slice(0, 2)).toEqual(['ev', 'user'])
  })
  it('validates type and size', () => {
    const f = (type: string, size: number) => ({ type, size } as File)
    expect(checkImage(f('image/png', 1000), 'event-media')).toBeNull()
    expect(checkImage(f('application/pdf', 1000), 'event-media')).toMatch(/JPG/)
    expect(checkImage(f('application/pdf', 1000), 'payment-evidence')).toBeNull()
    expect(checkImage(f('image/png', 6 * 1024 * 1024), 'event-media')).toMatch(/too large/)
    // payment proofs follow their bucket's 5 MB limit even though PDFs are allowed
    expect(checkImage(f('application/pdf', 7 * 1024 * 1024), 'payment-evidence')).toMatch(/max 5 MB/)
    expect(checkImage(f('application/pdf', 7 * 1024 * 1024), 'event-layouts')).toBeNull()
  })
})

describe('labels', () => {
  it('slugifies event names', () => expect(slugify('Winter Makers Mélà 2026!')).toBe('winter-makers-mela-2026'))
  it('labels statuses in words with a tone', () => {
    expect(label(BOOKING, 'payment_submitted')).toEqual(['Verification pending', 'warn'])
    expect(label(ASSIST, 'unknown')).toEqual(['unknown', 'neutral'])
  })
  it('formats rupees and missing prices', () => {
    expect(money(4500)).toMatch(/4,500/)
    expect(money(null)).toBe('Price on request')
  })
  it('formats event dates in the venue time zone', () => {
    expect(when('2026-12-26T10:30:00Z', '2026-12-28T16:30:00Z')).toBe('26 Dec – 28 Dec 2026')
    expect(when(null)).toBe('Dates to be announced')
  })
})

import { likeText, safeNext } from './api'
describe('safeNext', () => {
  it('keeps in-app paths', () => { expect(safeNext('/e/winter-mela')).toBe('/e/winter-mela'); expect(safeNext('%2Fvendor%2Frequests')).toBe('/vendor/requests') })
  it('rejects other sites and tricks', () => {
    for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', '/%5Cevil.com', '%2F%2Fevil.com', '/\tevil', 'javascript:alert(1)', '%E0%A4%A']) expect(safeNext(bad)).toBe('/')
  })
  it('uses the fallback when empty', () => { expect(safeNext(null, '/vendor')).toBe('/vendor') })
})

describe('likeText', () => {
  it('escapes wildcards so search is literal', () => {
    expect(likeText('50% off')).toBe('50\\% off'); expect(likeText('a_b')).toBe('a\\_b'); expect(likeText('c\\d')).toBe('c\\\\d')
  })
  it('trims and drops empty input', () => { expect(likeText('  Mela ')).toBe('Mela'); expect(likeText('   ')).toBeUndefined(); expect(likeText(null)).toBeUndefined() })
})
