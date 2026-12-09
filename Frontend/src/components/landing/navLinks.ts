import { DEMO_ENABLED } from '../../demo/config'
import { withBase } from '../../utils/withBase'

// Shared by the Navbar and the Footer, so both menus always stay in sync.
// withBase('/#how') works from ANY page and ANY host ("/" locally, "/SafeMe/" on GitHub Pages).
// `as const` keeps each key as an exact string type ('nav.how'…),
// which lets the typed t() function check that the key really exists.
const LINKS = [
  { href: withBase('/#how'), key: 'nav.how' },
  { href: withBase('/#modules'), key: 'nav.modules' },
  { href: withBase('/#tracker'), key: 'nav.tracker' },
  { href: withBase('/alerts'), key: 'nav.alerts' },
  { href: withBase('/documents'), key: 'nav.documents' },
  { href: withBase('/login'), key: 'nav.login' },
] as const

// PRESENTATION DEMO link, only while the demo is switched on
const DEMO_LINK = { href: withBase('/demo'), key: 'nav.demo' } as const

export const NAV_LINKS = DEMO_ENABLED ? [...LINKS, DEMO_LINK] : [...LINKS]
