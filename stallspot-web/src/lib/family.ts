/* The StallSpot family: one source for /family, the pillar pages and the home page's "Grow with StallSpot" row.
   `pitch` and `ask` are the vendor-facing lines on the home page; only pillars with them appear there. */
type Pillar = { key: string; name: string; line: string; for: string; points: string[]; pitch?: string; ask?: string; live?: boolean }
export const PILLARS: Pillar[] = [
  { key: 'gifting', name: 'StallSpot Gifting', ask: 'Get your product into a StallSpot gift box', pitch: 'Fill one spot in our Starter to Signature boxes and reach buyers between markets.', line: 'Curated gift boxes filled with products from vendors you meet at our events.', for: 'Vendors with products that make good gifts',
    points: ['Four boxes, from a starter box to a premium box for offices and festivals.', 'Each box has a few product spots. A vendor fills one spot with one product.',
      'Every box carries a card naming the makers inside, so buyers can find you at the next market.'] },
  { key: 'connect', name: 'StallSpot Connect', line: 'A directory where organizers, vendors, decorators, venues and other event services find each other.', for: 'Everyone who makes events happen',
    points: ['Profiles by role: organizers, vendors, decorators, venues, photographers, sound and lights, tents and furniture.', 'Search by city and role, see past events, and send an enquiry in one step.',
      'Includes office and cafeteria brand days: companies looking for vendors can post them here.'] },
  { key: 'spotlight', name: 'StallSpot Spotlight', ask: 'Win a sponsored stall', pitch: 'Enter our challenges, get the community’s votes, and take a free stall at a special event.', line: 'Win a sponsored stall at a special event through community challenges and voting.', for: 'Vendors and new brands',
    points: ['We announce a challenge with a theme, like “best festive product” or “most creative stall”.', 'Brands enter with photos and a short story. The community votes, one vote per account.',
      'Winners get a sponsored stall space at a special event, and are featured on StallSpot.'] },
  { key: 'gather', live: true, name: 'StallSpot Gather', ask: 'Meet, learn and grow', pitch: 'Meetups and workshops on pricing, stall display and packaging, with vendors near you.', line: 'Meetups and workshops for the StallSpot community.', for: 'Vendors, organizers and makers',
    points: ['Vendor meetups, organizer roundtables, and hands-on workshops (pricing, stall display, packaging).', 'Small, city-based and easy to join. RSVP in one tap, free.',
      'A place to meet the people you’ll share a market with.'] },
  { key: 'community', live: true, name: 'StallSpot Community', line: 'WhatsApp groups and channels for vendors and organizers, by city and interest.', for: 'Anyone who wants to stay in the loop',
    points: ['City groups for vendors and organizers: new events, tips and last-minute stall openings.', 'Clear rules and moderators, so groups stay useful and spam-free.',
      'Sign in to see the group links for your city.'] },
  { key: 'originals', live: true, name: 'StallSpot Originals', ask: 'Sell at StallSpot’s own markets', pitch: 'Signature events we run ourselves. Book a stall like any other event.', line: 'Signature markets and events run by StallSpot itself.', for: 'Vendors and visitors',
    points: ['Markets we plan and run, with stalls booked through StallSpot like any other event.', 'A showcase for Spotlight winners and Gifting vendors.'] },
]

