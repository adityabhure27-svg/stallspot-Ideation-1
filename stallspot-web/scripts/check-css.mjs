// Fails if styles.css defines a class no component, page or index.html uses (dead CSS).
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const walk = d => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p] })
const code = [...walk('src').filter(f => f.endsWith('.tsx')), 'index.html'].map(f => readFileSync(f, 'utf8')).join('\n')
const css = readFileSync('src/styles.css', 'utf8').replace(/url\([^)]*\)|\d+\.\d+/g, '')
const classes = [...new Set([...css.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]))]
const dynamic = ['badge-', 'note-', 'btn-'] // built as `${prefix}${tone|variant}` in ui.tsx
const unused = classes.filter(c => !dynamic.some(d => c.startsWith(d)) && !new RegExp(`(?<![\\w-])${c}(?![\\w-])`).test(code))
if (unused.length) { console.error(`Unused CSS classes: ${unused.join(', ')}`); process.exit(1) }
console.log(`CSS: ${classes.length} classes, all in use`)
