import { useSyncExternalStore } from 'react'

/* "Your city", like BookMyShow: chosen once (or detected), remembered on this device, and used by Discover, Explore,
   search and the assistant so people see their own city's events. A region groups nearby city names the way
   listings spell them (Delhi-NCR = Delhi, New Delhi, Gurugram, Noida…). Coordinates stay on the device. */
type Region = { name: string; art: string; cities: string[]; lat: number; lng: number }
export const REGIONS: Region[] = [
  { name: 'Mumbai', art: 'mumbai', cities: ['Mumbai', 'Navi Mumbai', 'Thane', 'Bombay'], lat: 19.076, lng: 72.878 },
  { name: 'Delhi-NCR', art: 'delhi', cities: ['Delhi', 'New Delhi', 'Gurugram', 'Gurgaon', 'Noida', 'Greater Noida', 'Ghaziabad', 'Faridabad'], lat: 28.614, lng: 77.209 },
  { name: 'Bengaluru', art: 'bengaluru', cities: ['Bengaluru', 'Bangalore'], lat: 12.972, lng: 77.595 },
  { name: 'Hyderabad', art: 'hyderabad', cities: ['Hyderabad', 'Secunderabad'], lat: 17.385, lng: 78.487 },
  { name: 'Pune', art: 'pune', cities: ['Pune', 'Pimpri-Chinchwad'], lat: 18.52, lng: 73.857 },
  { name: 'Chennai', art: 'chennai', cities: ['Chennai', 'Madras'], lat: 13.083, lng: 80.271 },
  { name: 'Kolkata', art: 'kolkata', cities: ['Kolkata', 'Calcutta', 'Howrah'], lat: 22.573, lng: 88.364 },
  { name: 'Ahmedabad', art: 'ahmedabad', cities: ['Ahmedabad', 'Gandhinagar'], lat: 23.023, lng: 72.571 },
  { name: 'Jaipur', art: 'jaipur', cities: ['Jaipur'], lat: 26.912, lng: 75.787 },
  { name: 'Goa', art: 'goa', cities: ['Goa', 'Panaji', 'Panjim', 'Anjuna', 'Margao', 'Madgaon', 'Mapusa', 'Vasco', 'Assagao', 'Vagator', 'Calangute'], lat: 15.4909, lng: 73.8278 },
  { name: 'Kochi', art: 'kochi', cities: ['Kochi', 'Cochin', 'Ernakulam'], lat: 9.931, lng: 76.267 },
  { name: 'Chandigarh', art: 'chandigarh', cities: ['Chandigarh', 'Mohali', 'Panchkula'], lat: 30.733, lng: 76.779 },
]
export const ALL_INDIA = 'All India'
const KEY = 'stallspot.city'

/** The region for a stored or typed name; a city we don't group becomes its own one-city region. */
export function regionFor(name: string | null | undefined): Region | null {
  const n = (name ?? '').trim().toLowerCase()
  if (!n || n === ALL_INDIA.toLowerCase()) return null
  return REGIONS.find(r => r.name.toLowerCase() === n || r.cities.some(c => c.toLowerCase() === n))
    ?? { name: name!.trim(), art: '', cities: [name!.trim()], lat: 0, lng: 0 }
}

/** Nearest region to a position, if within ~120 km. */
export function nearestRegion(lat: number, lng: number): Region | null {
  const km = (r: Region) => { const dLat = (r.lat - lat) * Math.PI / 180, dLng = (r.lng - lng) * Math.PI / 180
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * Math.PI / 180) * Math.cos(r.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2
    return 6371 * 2 * Math.asin(Math.sqrt(a)) }
  const best = [...REGIONS].sort((a, b) => km(a) - km(b))[0]
  return best && km(best) <= 120 ? best : null
}

const read = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const subs = new Set<() => void>()
export function setMyCity(name: string) {
  try { localStorage.setItem(KEY, name) } catch { /* private mode: this visit only */ }
  mem = name; subs.forEach(f => f())
}
let mem: string | null = read()
const subscribe = (f: () => void) => {
  subs.add(f)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { mem = e.newValue; f() } }
  window.addEventListener('storage', onStorage)
  return () => { subs.delete(f); window.removeEventListener('storage', onStorage) }
}
/** null = not chosen yet (ask), ALL_INDIA = everywhere, otherwise a region name. */
export function useMyCity(): string | null { return useSyncExternalStore(subscribe, () => mem, () => null) }
/** Ask the city picker to open (the header button and first visits). */
export const openCityPicker = () => window.dispatchEvent(new Event('stallspot:city'))
