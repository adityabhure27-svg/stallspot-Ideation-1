/** Expand "B-1..B-12, C-1..C-6, A1" into codes. */
export function expandCodes(input: string): string[] {
  const out: string[] = []
  for (const raw of input.split(/[,\n]/).map(s => s.trim()).filter(Boolean)) {
    const m = /^(.*?)(\d+)\s*\.\.\s*(?:\1)?(\d+)$/.exec(raw)
    if (m) { const [, pre, a, b] = m; const lo = +a, hi = +b; if (hi - lo <= 500) for (let i = Math.min(lo, hi); i <= Math.max(lo, hi); i++) out.push(`${pre}${String(i).padStart(a.length, '0')}`) }
    else out.push(raw)
  }
  return [...new Set(out)]
}
