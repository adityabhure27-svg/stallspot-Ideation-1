import { describe, expect, it } from 'vitest'
import { checkImage, errorCode, friendlyError, slugify, storagePath, toMarker } from './api'
import { nextRowPrefix, rowCodes } from './stalls'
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

describe('stall rows', () => {
  it('numbers a row with padding', () => {
    expect(rowCodes('A', 3)).toEqual(['A-01', 'A-02', 'A-03'])
    expect(rowCodes('b', 2, 9)).toEqual(['B-09', 'B-10'])
    expect(rowCodes('C', 3, 99)).toEqual(['C-099', 'C-100', 'C-101'])
  })
  it('cleans the prefix and refuses bad counts', () => {
    expect(rowCodes(' food court! ', 1)).toEqual(['FOODCOUR-01'])
    expect(rowCodes('A', 0)).toEqual([])
    expect(rowCodes('A', 500)).toEqual([])
    expect(rowCodes('', 3)).toEqual([])
  })
  it('suggests the next free row letter', () => {
    expect(nextRowPrefix([])).toBe('A')
    expect(nextRowPrefix(['A-01', 'B-01'])).toBe('C')
    expect(nextRowPrefix(Array.from({ length: 26 }, (_, i) => `${String.fromCharCode(65 + i)}-01`))).toBe('AA')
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

describe('publishedFirst', () => {
  it('puts open events first, then live, closed, drafts, then past ones', async () => {
    const { publishedFirst } = await import('./labels')
    const soon = new Date(Date.now() + 864e5).toISOString(), gone = new Date(Date.now() - 864e5).toISOString()
    const rows = [
      { id: 'd', status: 'draft', starts_at: soon }, { id: 'old', status: 'published', starts_at: gone },
      { id: 'c', status: 'registration_closed', starts_at: soon }, { id: 'p1', status: 'published', starts_at: soon },
      { id: 'o', status: 'ongoing', starts_at: soon }, { id: 'p2', status: 'published', starts_at: soon },
    ]
    expect(publishedFirst(rows).map(r => r.id)).toEqual(['p1', 'p2', 'o', 'c', 'd', 'old'])
  })
})
