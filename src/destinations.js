export const categories = ['All destinations', 'Beaches', 'Mountains', 'Adventure', 'Culture', 'Historical']
export const budgetFields = ['Hotel', 'Food', 'Transport', 'Activities']
export const styles = ['Any style', 'Relaxed', 'Adventure', 'Culture', 'Food & drink', 'Family', 'Romantic']
export const destinations = [
  {
    id: 'bali', name: 'Bali', country: 'Indonesia', tags: ['Beaches', 'Adventure', 'Culture'], cost: 65, badge: 'Trending', lat: -8.5069, lon: 115.2625,
    description: 'Rice terraces, sacred temples, and slow mornings on the island of the gods.',
    season: 'April–October for generally drier weather', transport: 'Book a driver for longer cross-island journeys. Walking works best within individual neighborhoods.', stay: 'Ubud for culture and rice terraces, or Sanur for a quieter beach base.',
    stops: [['Tegallalang Rice Terraces', -8.4312, 115.2792, 'Attraction'], ['Pura Tirta Empul', -8.4154, 115.3152, 'Attraction'], ['Ubud Palace', -8.5066, 115.2625, 'Attraction'], ['Nusantara by Locavore', -8.5084, 115.2646, 'Restaurant'], ['Alaya Resort Ubud', -8.519, 115.2634, 'Hotel']]
  },
  {
    id: 'santorini', name: 'Santorini', country: 'Greece', tags: ['Beaches', 'Culture', 'Historical'], cost: 145, badge: 'Popular', lat: 36.4618, lon: 25.3753,
    description: 'Blue-domed villages, volcanic shores, and sunsets over the Aegean.',
    season: 'May–June or September–October for shoulder season', transport: 'Use buses via Fira or pre-book a transfer for early flights and late arrivals.', stay: 'Fira for transport connections, or Oia for easy evening caldera walks.',
    stops: [['Oia Castle', 36.4605, 25.373, 'Attraction'], ['Archaeological Site of Akrotiri', 36.3512, 25.403, 'Attraction'], ['Fira', 36.4166, 25.4324, 'Attraction'], ['Metaxi Mas', 36.3844, 25.4558, 'Restaurant'], ['Canaves Oia Suites', 36.4625, 25.3814, 'Hotel']]
  },
  {
    id: 'interlaken', name: 'Interlaken', country: 'Switzerland', tags: ['Mountains', 'Adventure'], cost: 165, badge: 'Trending', lat: 46.6863, lon: 7.8632,
    description: 'Turquoise lakes, alpine trails, and a front-row seat to the Swiss Alps.',
    season: 'June–September for hiking at accessible elevations', transport: 'Use regional trains and lake boats. Check mountain lift schedules before setting out.', stay: 'Stay near Interlaken Ost for easy connections to the Jungfrau region.',
    stops: [['Höhematte Park', 46.6864, 7.8608, 'Attraction'], ['Harder Kulm', 46.6965, 7.8534, 'Attraction'], ['Lake Brienz, Bönigen', 46.6897, 7.9006, 'Attraction'], ['Restaurant Taverne', 46.6881, 7.8654, 'Restaurant'], ['Hotel Interlaken', 46.6881, 7.8655, 'Hotel']]
  },
  {
    id: 'kyoto', name: 'Kyoto', country: 'Japan', tags: ['Culture', 'Historical'], cost: 110, badge: '', lat: 35.0116, lon: 135.7681,
    description: 'Temple gardens, lantern-lit lanes, and centuries of living tradition.',
    season: 'March–May or October–November', transport: 'Combine metro and rail with walking; use buses where rail connections are limited.', stay: 'Kyoto Station for fast connections, or Higashiyama for historic streets.',
    stops: [['Fushimi Inari Taisha', 34.9671, 135.7727, 'Attraction'], ['Kiyomizu-dera', 34.9949, 135.785, 'Attraction'], ['Nishiki Market', 35.005, 135.7649, 'Attraction'], ['Honke Owariya', 35.0131, 135.7611, 'Restaurant'], ['Kyoto Granbell Hotel', 35.0031, 135.7728, 'Hotel']]
  },
  {
    id: 'amalfi', name: 'Amalfi Coast', country: 'Italy', tags: ['Beaches', 'Historical'], cost: 155, badge: '', lat: 40.634, lon: 14.6027,
    description: 'Pastel villages, lemon groves, and cliffside walks above the sea.',
    season: 'May–June or September for shoulder season', transport: 'Compare seasonal ferries and buses. Allow extra time on coastal roads.', stay: 'Amalfi for connections or Minori for a smaller base.',
    stops: [['Amalfi Cathedral', 40.6344, 14.6027, 'Attraction'], ['Villa Rufolo', 40.6486, 14.6119, 'Attraction'], ['Spiaggia Grande', 40.6273, 14.4865, 'Attraction'], ['Da Gemma', 40.6346, 14.6026, 'Restaurant'], ['Hotel Marina Riviera', 40.6335, 14.6047, 'Hotel']]
  },
  {
    id: 'cappadocia', name: 'Cappadocia', country: 'Türkiye', tags: ['Adventure', 'Mountains', 'Historical'], cost: 80, badge: 'Popular', lat: 38.6431, lon: 34.8305,
    description: 'Otherworldly valleys, cave dwellings, and balloon-filled mornings.',
    season: 'April–June or September–October', transport: 'Arrange shared transfers from the airport and check valley trail conditions before hiking.', stay: 'Göreme is a practical base for valley walks and tours.',
    stops: [['Göreme Open-Air Museum', 38.6402, 34.8443, 'Attraction'], ['Uçhisar Castle', 38.6305, 34.8053, 'Attraction'], ['Love Valley', 38.6618, 34.8201, 'Attraction'], ['Seten Restaurant', 38.6423, 34.8253, 'Restaurant'], ['Sultan Cave Suites', 38.6423, 34.8253, 'Hotel']]
  }
]

export const usd = value => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(value)
export const dayCount = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000 + 1
export const today = () => { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
export const dateLabel = value => new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(new Date(value + 'T00:00:00Z'))
export const mapLink = (query) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
export const bookingLink = (destination, start, end, travelers) => 'https://www.booking.com/searchresults.html?' + new URLSearchParams({ ss: destination, ...(start ? { checkin: start, checkout: end, group_adults: travelers } : {}) })