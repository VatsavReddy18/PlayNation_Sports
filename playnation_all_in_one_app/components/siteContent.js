// Keep landing-page copy in one place so PlayNation text is easy to customize.
export const siteContent = {
  brand: 'PlayNation',
  pageTitle: 'Home | PlayNation',
  hero: {
    title: 'Own The Court',
    tagline: ['Pickleball First,', 'Every Sport Welcome'],
    navigation: [['Platform Features', '#programs'], ['Find a Place to Play', '#facilities']],
    cards: [
      { brand: 'PlayNation', title: 'Run Your Tournament', cta: 'Explore features', href: '/host', hostGate: true },
      { brand: 'PlayNation Live', title: 'Score Every Point', cta: 'See live scoring', href: '/live' },
      { brand: 'PlayNation Courts', title: 'Find Your Next Game', cta: 'Explore booking', href: '/courts' }
    ]
  },
  trust: {
    heading: 'Built For',
    eyebrow: 'For every sports community',
    badge: '4',
    badgeLabel: 'Core tools for your sports community',
    items: [
      { words: ['Tournament', 'Hosts', 'Stay', 'In Control'], name: 'Tournament Management', role: 'For organizers', href: '/host', hostGate: true },
      { words: ['A Clear', 'Path', 'To Your', 'Next Level'], name: 'Rankings & Leaderboards', role: 'For every competitor', href: '/rankings' },
      { words: ['Find', 'Your Next', 'Court', 'And Game'], name: 'Court Booking', role: 'For local players', href: '/courts' }
    ],
    note: 'One home for every match',
    description: 'Bring players, hosts, and fans together with tools for tournaments, scores, rankings, and court time.'
  },
  featuresSection: { eyebrow: 'The PlayNation platform', title: ['Everything', 'in play'] },
  features: [
    ['01', 'Tournament Management', 'Create events, organize divisions, and keep every participant up to date.', '/host', true],
    ['02', 'Live Scoring', 'Follow match progress and results as the action unfolds.', '/live'],
    ['03', 'Rankings & Leaderboards', 'Track performance and see how players rise across the community.', '/rankings'],
    ['04', 'Ground & Court Booking', 'Find a place to play and keep court plans in one place.', '/courts']
  ],
  places: [
    { image: '1.webp', name: 'Tournament HQ', description: 'Keep event details, divisions, and player updates together.', alt: 'Athlete playing on an outdoor court', tone: 'clay', href: '/host', hostGate: true },
    { image: '4.webp', name: 'Court Booking', description: 'Help players discover places and plan their next game.', alt: 'Athlete playing on a blue hard court', tone: 'blue', href: '/courts' }
  ],
  placesSection: { title: ['More Than', 'A Place', 'To Play'], description: 'From tournament operations to court discovery, PlayNation brings the tools for your next game into one place.' },
  statsSection: { eyebrow: 'One platform, more ways to play', title: ['Made for', 'match day'] },
  stats: [['01', 'Connected sports platform'], ['04', 'Core player tools'], ['All levels', 'Open to every player'], ['Every match', 'Built around play']],
  testimonialsSection: { eyebrow: 'For the whole sports community', title: ['Made for', 'the next match'] },
  testimonials: [
    ['I can keep tournament updates and player communication in one place.', 'Community Host', 'Tournament organizer'],
    ['Following live scores makes it easy to stay part of the match, wherever I am.', 'PlayNation Player', 'Pickleball community'],
    ['Having rankings and court discovery together makes planning my next game simple.', 'PlayNation Member', 'Multi-sport player']
  ],
  footer: {
    ctaEyebrow: 'Get started',
    ctaTitle: ['Ready to', 'play?'],
    ctaButton: 'Book a Visit',
    brandDescription: 'A home for pickleball and every sport community ready to play, compete, and grow.',
    email: 'play@playnation.com',
    copyright: '© 2026 PlayNation. All rights reserved.',
    phone: '',
    location: 'Online sports community',
    columns: [
      ['Platform', [['Tournament Management', '/host'], ['Live Scoring', '/live'], ['Rankings', '/rankings'], ['Court Booking', '/courts']]],
      ['Community', [['Players', '/discover'], ['Hosts', '/host/register'], ['Sports', '/app'], ['Get started', '/signup']]],
      ['Company', [['About', '/'], ['Features', '/app'], ['Contact', '/#contact'], ['Help', '/#contact']]]
    ]
  }
};
