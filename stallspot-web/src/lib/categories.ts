/** Event categories: one list for the app, the server-rendered page tags and the sitemap. `one` is the singular noun used in sentences. */
export const CATEGORIES: { key: string; label: string; one: string; icon: string; bg: string; fg: string }[] = [
  { key: 'flea_market', one: 'flea market', label: 'Flea Markets', icon: 'bag', bg: '#FFF3B0', fg: '#7A5B00' },
  { key: 'food_festival', one: 'food festival', label: 'Food Festivals', icon: 'food', bg: '#FDE4E6', fg: '#B01D24' },
  { key: 'art_craft', one: 'art and craft fair', label: 'Art & Craft', icon: 'palette', bg: '#E2ECF8', fg: '#1D4E89' },
  { key: 'music', one: 'music event', label: 'Music', icon: 'music', bg: '#EFEAFB', fg: '#4B3592' },
  { key: 'spiritual', one: 'spiritual gathering', label: 'Spiritual', icon: 'lotus', bg: '#FFE6DC', fg: '#8A3417' },
  { key: 'exhibition', one: 'exhibition', label: 'Exhibitions', icon: 'easel', bg: '#DDF0EA', fg: '#1E5A4C' },
  { key: 'lifestyle', one: 'lifestyle market', label: 'Lifestyle', icon: 'sparkle', bg: '#FFF0D9', fg: '#7A4A00' },
  { key: 'corporate', one: 'office or cafeteria market day', label: 'Office & Cafeteria Days', icon: 'store', bg: '#E8F1EE', fg: '#1E5A4C' },
  { key: 'meetup', one: 'meetup', label: 'Meetups', icon: 'users', bg: '#E6F0FF', fg: '#1D4E89' },
  { key: 'other', one: 'event', label: 'Other', icon: 'grid', bg: '#F3F4F6', fg: '#374151' },
]
export const catOf = (k?: string | null) => CATEGORIES.find(c => c.key === k) ?? CATEGORIES[CATEGORIES.length - 1]
