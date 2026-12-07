/** Codes for one row of stalls: rowCodes('A', 3) → A-01, A-02, A-03 (numbers padded to at least 2 digits). */
export function rowCodes(prefix: string, count: number, start = 1): string[] {
  const p = prefix.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase()
  if (!p || !Number.isInteger(count) || count < 1 || count > 200 || !Number.isInteger(start) || start < 0) return []
  const width = Math.max(2, String(start + count - 1).length)
  return Array.from({ length: count }, (_, i) => `${p}-${String(start + i).padStart(width, '0')}`)
}

/** Next row letter after the ones in use: A, B … Z, then AA, AB … */
export function nextRowPrefix(used: string[]): string {
  const taken = new Set(used.map(c => c.split('-')[0].toUpperCase()))
  for (let i = 0; i < 702; i++) {
    const p = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26))
    if (!taken.has(p)) return p
  }
  return 'R'
}
