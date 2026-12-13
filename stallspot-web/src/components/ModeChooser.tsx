import { Link } from 'react-router-dom'
import { Icon } from './Brand'

type Mode = 'lead_generation' | 'website_booking' | 'combined'

/* The two ways to run an event on StallSpot (and both together), each with a short plain-words overview. */
const MODES: { key: Mode; icon: string; title: string; best: string; steps: string[] }[] = [
  { key: 'lead_generation', icon: 'inbox', title: 'Collect leads', best: 'Big or curated events where you pick vendors yourself.',
    steps: ['Vendors send an enquiry or ask for a call', 'You talk to them and decide', 'You arrange stalls and payment outside StallSpot'] },
  { key: 'website_booking', icon: 'store', title: 'Book stalls online', best: 'Markets with a stall map and fixed prices.',
    steps: ['Vendors pick a stall on your layout and request it', 'You offer the stall; they pay you directly', 'You check the payment, then the booking is confirmed'] },
  { key: 'combined', icon: 'grid', title: 'Both', best: 'Online booking, plus enquiries from vendors who have questions first.',
    steps: ['Stall requests and enquiries arrive in one place'] },
]

export function ModeChooser({ value, onChange }: { value: Mode; onChange: (m: Mode) => void }) {
  return (
    <fieldset className="mode-choose">
      <legend className="field-label">How vendors join</legend>
      <div className="mode-grid" role="radiogroup" aria-label="How vendors join">
        {MODES.map(m => (
          <label key={m.key} className={`mode-card ${value === m.key ? 'on' : ''} ${m.key === 'combined' ? 'mode-both' : ''}`}>
            <input type="radio" name="operating_mode" value={m.key} checked={value === m.key} onChange={() => onChange(m.key)} />
            <span className="mode-head"><Icon name={m.icon} size={20} /><strong>{m.title}</strong>{value === m.key && <span className="mode-tick" aria-hidden="true">✓</span>}</span>
            <span className="small muted">Best for: {m.best}</span>
            <ol className="mode-steps small">{m.steps.map(s => <li key={s}>{s}</li>)}</ol>
          </label>
        ))}
      </div>
      <p className="caption">You can change this later. <Link to="/help#modes">Which should I pick?</Link></p>
    </fieldset>
  )
}
