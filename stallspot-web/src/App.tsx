import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useState, type ComponentType, type ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { isConfigured } from './lib/supabase'
import { SessionProvider, useSession, type Workspace } from './lib/session'
import { ago } from './lib/labels'
import { Button, Loading, ToastProvider } from './ui'
import { BrandLogo, Icon } from './components/Brand'
import { TourButton, TourProvider } from './components/Tour'
import { AssistantLauncher } from './components/AssistantLauncher'
import { CityButton, CityPicker } from './components/CityPicker'
import { LegalGate } from './components/Consent'
import { ConnectionBanner, ErrorBoundary, NotFound } from './components/States'
import { AdminLogin, AuthPage, EventPage, ResetPassword, Start } from './pages/Public'
import { ClaimPage } from './pages/Claim'
import { Explore, Footer, Home } from './pages/Discover'
import { useTitle } from './ui'

/* Workspace portals load on demand, so public visitors only download the public pages. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyNamed<M extends Record<string, any>, K extends keyof M>(load: () => Promise<M>, name: K) {
  // a dropped connection gets one quiet retry before the error screen
  const once = () => load().catch(() => new Promise<M>((ok, fail) => window.setTimeout(() => load().then(ok, fail), 1200)))
  return lazy(() => once().then(m => ({ default: m[name] as ComponentType<any> })))
}
const vendorPages = () => import('./pages/Vendor')
const orgPages = () => import('./pages/Organizer')
const adminPages = () => import('./pages/Admin')
const VendorActivity = lazyNamed(vendorPages, 'VendorActivity'), VendorHelp = lazyNamed(vendorPages, 'VendorHelp'), VendorProfile = lazyNamed(vendorPages, 'VendorProfile')
const OrgOverview = lazyNamed(orgPages, 'OrgOverview'), OrgEvents = lazyNamed(orgPages, 'OrgEvents'), OrgEventEditor = lazyNamed(orgPages, 'OrgEventEditor'), OrgLeads = lazyNamed(orgPages, 'OrgLeads'),
  OrgBookings = lazyNamed(orgPages, 'OrgBookings'), OrgPayments = lazyNamed(orgPages, 'OrgPayments'), OrgAnalytics = lazyNamed(orgPages, 'OrgAnalytics'), OrgHelp = lazyNamed(orgPages, 'OrgHelp'),
  OrgStaff = lazyNamed(orgPages, 'OrgStaff'), OrgSettings = lazyNamed(orgPages, 'OrgSettings')
const brandPages = () => import('./pages/Brands')
const BrandPage = lazyNamed(brandPages, 'BrandPage'), BrandEditor = lazyNamed(brandPages, 'BrandEditor'), FindVendors = lazyNamed(brandPages, 'FindVendors')
const legalPages = () => import('./pages/Legal')
const HelpPage = lazyNamed(() => import('./pages/Help'), 'HelpPage')
const familyPages = () => import('./pages/Family')
const FamilyHub = lazyNamed(familyPages, 'FamilyHub'), FamilyPage = lazyNamed(familyPages, 'FamilyPage')
const LegalPage = lazyNamed(legalPages, 'LegalPage'), LegalIndex = lazyNamed(legalPages, 'LegalIndex'), DeleteAccountPage = lazyNamed(legalPages, 'DeleteAccountPage'), AdminReports = lazyNamed(legalPages, 'AdminReports')
const planPages = () => import('./pages/Plans')
const OrgPlans = lazyNamed(planPages, 'OrgPlans'), AdminPlanPayments = lazyNamed(planPages, 'AdminPlanPayments')
const StaffHome = lazyNamed(() => import('./pages/Staff'), 'StaffHome')
const AdminOverview = lazyNamed(adminPages, 'AdminOverview'), AdminOrganizers = lazyNamed(adminPages, 'AdminOrganizers'), AdminPlans = lazyNamed(adminPages, 'AdminPlans'),
  AdminAudit = lazyNamed(adminPages, 'AdminAudit'), AdminSettings = lazyNamed(adminPages, 'AdminSettings'), AdminFamily = lazyNamed(adminPages, 'AdminFamily'),
  AdminOutreach = lazyNamed(adminPages, 'AdminOutreach'),
  AdminBrands = lazyNamed(adminPages, 'AdminBrands'),
  AdminPartners = lazyNamed(adminPages, 'AdminPartners')
const desk = () => import('./pages/AdminDesk')
const AdminCustomers = lazyNamed(desk, 'AdminCustomers'), AdminCustomer = lazyNamed(desk, 'AdminCustomer'), AdminSupport = lazyNamed(desk, 'AdminSupport'),
  AdminTicket = lazyNamed(desk, 'AdminTicket'), AdminSales = lazyNamed(desk, 'AdminSales'), AdminLead = lazyNamed(desk, 'AdminLead'),
  AdminSetup = lazyNamed(desk, 'AdminSetup'), AdminSetupEvent = lazyNamed(desk, 'AdminSetupEvent')
const assistant = () => import('./components/Assistant')
const SupportPage = lazyNamed(assistant, 'SupportPage')
const teamPages = () => import('./pages/Team')
const AdminTeam = lazyNamed(teamPages, 'AdminTeam'), VerifyPage = lazyNamed(teamPages, 'VerifyPage')

/** A nav link; `group` starts a labelled section in the sidebar and the phone More sheet. */
type Item = [to: string, label: string, icon: string, group?: string]
const NAV: Record<Workspace, Item[]> = {
  vendor: [['/vendor', 'Overview', 'home'], ['/explore', 'Discover', 'search'], ['/vendor/requests', 'My stall requests', 'inbox'], ['/vendor/bookings', 'My bookings', 'ticket'],
    ['/vendor/payments', 'Payments', 'wallet'], ['/vendor/help', 'Event assistance', 'help'], ['/vendor/brand', 'My brand page', 'store'], ['/vendor/profile', 'Profile', 'user'], ['/family', 'StallSpot family', 'sparkle'], ['/help', 'Help & FAQ', 'book']],
  organizer: [['/organizer', 'Overview', 'home'], ['/organizer/events', 'Events', 'calendar'], ['/organizer/leads', 'Leads', 'users'], ['/organizer/vendors', 'Find vendors', 'search'], ['/organizer/bookings', 'Bookings', 'ticket'],
    ['/organizer/payments', 'Payments', 'wallet'], ['/organizer/plans', 'Plans & billing', 'bag'], ['/organizer/analytics', 'Analytics', 'chart'], ['/organizer/help', 'Event assistance', 'help'], ['/organizer/staff', 'Staff', 'shield'], ['/organizer/settings', 'Settings', 'settings'], ['/family', 'StallSpot family', 'sparkle'], ['/help', 'Help & FAQ', 'book']],
  staff: [['/staff', 'Assignments', 'list'], ['/explore', 'Discover', 'search']],
  admin: [['/admin', 'Today', 'home'],
    ['/admin/customers', 'Customers', 'user', 'Support & sales'], ['/admin/support', 'Support inbox', 'inbox'], ['/admin/sales', 'Sales pipeline', 'chart'], ['/admin/setup', 'Event setup', 'calendar'],
    ['/admin/organizers', 'Organizers', 'users', 'Run the platform'], ['/admin/payments', 'Plan payments', 'wallet'], ['/admin/reports', 'Reports', 'flag'],
    ['/admin/outreach', 'Markets', 'calendar', 'Growth & marketing'], ['/admin/brands', 'Brands', 'palette'], ['/admin/partners', 'Organizer & venue leads', 'pin'], ['/admin/family', 'Originals & community', 'sparkle'],
    ['/admin/plans', 'Plans & coupons', 'ticket', 'Business'], ['/admin/team', 'Team & IDs', 'shield'],
    ['/admin/audit', 'Audit log', 'list', 'System'], ['/admin/settings', 'Settings', 'settings']],
}
const HOME: Record<Workspace, string> = { vendor: '/vendor', organizer: '/organizer', staff: '/staff', admin: '/admin' }
const WS_LABEL: Record<Workspace, string> = { vendor: 'Vendor', organizer: 'Organizer', staff: 'Staff', admin: 'Admin' }
const isEnd = (to: string) => to.split('/').length === 2
const short = (l: string) => l.replace('Plan payments', 'Payments').replace('My stall requests', 'Requests').replace('My bookings', 'Bookings').replace('Event assistance', 'Help')

function Bell() {
  const { notifications, unread, markRead } = useSession()
  const loc = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [loc.pathname])
  return (
    <>
      <button className="icon-btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Icon name="bell" size={22} />{unread > 0 && <span className="count">{unread}</span>}
      </button>
      {open && (
        <div className="panel" role="dialog" aria-label="Notifications">
          <div className="row between"><h3>Notifications</h3>{unread > 0 && <Button variant="ghost" onClick={() => markRead()}>Mark all read</Button>}</div>
          {notifications.length === 0 && <p className="muted small">Nothing yet.</p>}
          {notifications.map(n => (
            <Link key={n.id} to={n.deep_link?.startsWith('/') ? routeFor(n.deep_link) : '/'} className={`notif ${n.read_at ? '' : 'unread'}`} onClick={() => !n.read_at && markRead([n.id])}>
              <strong className="small">{n.title}</strong>
              {n.body && <p className="small muted">{n.body}</p>}
              <p className="small muted">{ago(n.created_at)}</p>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

function WorkspaceSwitch() {
  const { current, available, setCurrent } = useSession()
  const nav = useNavigate()
  if (available.length < 2) return current ? <span className="badge badge-neutral">{WS_LABEL[current]}</span> : null
  return (
    <select aria-label="Switch workspace" value={current ?? ''} onChange={e => { const w = e.target.value as Workspace; setCurrent(w); nav(HOME[w]) }} style={{ width: 'auto', minHeight: 38, fontWeight: 600 }}>
      {available.map(w => <option key={w} value={w}>{WS_LABEL[w]}</option>)}
    </select>
  )
}

/** Public pages: glass top bar, discovery-first. */
/** A new page opens at its top; Back returns to where you were. Filter changes on the same page (?query) don't move you. */
const scrollSpots = new Map<string, number>()
function ScrollManager() {
  const { pathname, key, hash } = useLocation()
  const how = useNavigationType()
  useEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual'
    const save = () => scrollSpots.set(key, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    return () => window.removeEventListener('scroll', save)
  }, [key])
  useLayoutEffect(() => {
    if (hash) { // a link to a section (e.g. /help#how-book): wait for the page to render it, then bring it into view
      let n = 0
      const t = window.setInterval(() => {
        const el = document.getElementById(decodeURIComponent(hash.slice(1)))
        if (el) { el.scrollIntoView({ block: 'start' }); window.clearInterval(t) } else if (++n > 40) window.clearInterval(t)
      }, 50)
      return () => window.clearInterval(t)
    }
    const saved = how === 'POP' ? scrollSpots.get(key) : undefined
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (!saved) return
    // the page's content may still be loading: keep trying for a moment until it's tall enough
    let tries = 0
    const t = window.setInterval(() => {
      if (document.documentElement.scrollHeight - window.innerHeight >= saved || ++tries > 20) { window.scrollTo({ top: saved, behavior: 'instant' }); window.clearInterval(t) }
    }, 50)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, hash])
  return null
}

/** Every page: a loader while its code arrives, and a crash screen that clears when you go elsewhere. */
function Page({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary resetKey={pathname}><Suspense fallback={<div className="page"><Loading /></div>}>{children}</Suspense></ErrorBoundary>
}

function PublicShell({ children }: { children: ReactNode }) {
  const { session, current, signOut } = useSession()
  const nav = useNavigate()
  const links: Item[] = [['/', 'Discover', 'home'], ['/explore', 'Explore', 'search'], ['/saved', 'Saved', 'heart'], ['/start', 'For organizers', 'store']]
  const mobile: Item[] = [['/', 'Discover', 'home'], ['/explore', 'Explore', 'search'], ['/saved', 'Saved', 'heart'],
    session ? (current ? [HOME[current], 'Workspace', 'grid'] : ['/start', 'Account', 'user']) : ['/signin', 'Sign in', 'user']]
  return (
    <>
      <a href="#main" className="sr-only">Skip to content</a>
      <header className="top">
        <div className="top-in">
          <Link to="/" className="logo" aria-label="StallSpot home"><BrandLogo height={44} /></Link>
          <nav className="nav" aria-label="Main">{links.map(([to, l]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>{l}</NavLink>)}</nav>
          <div className="row">
            <CityButton className="hide-sm" />
            <TourButton />
            {session ? <>
              <Bell />
              {current && <Link className="btn btn-dark hide-sm" to={HOME[current]}>My workspace</Link>}
              <Button variant="ghost" onClick={async () => { await signOut(); nav('/') }}>Sign out</Button>
            </> : <>
              <Link className="btn btn-ghost hide-sm" to="/signin">Sign in</Link>
              <Link className="btn btn-dark" to="/signup" data-tour="join">Join StallSpot</Link>
            </>}
          </div>
        </div>
      </header>
      <div className="city-bar show-sm"><CityButton /></div>
      <main id="main"><Page>{children}</Page></main>
      <Footer />
      <nav className="tabbar" aria-label="Main">{mobile.map(([to, l, ic]) => <NavLink key={to + l} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={ic} size={22} />{l}</NavLink>)}</nav>
    </>
  )
}

/** Workspace pages: navy sidebar on desktop, glass bottom bar (+ More sheet) on phones. */
function WorkspaceShell({ ws, children }: { ws: Workspace; children: ReactNode }) {
  const { signOut, ws: info } = useSession()
  const nav = useNavigate()
  const loc = useLocation()
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [loc.pathname])
  const items = NAV[ws]
  const here = [...items].sort((a, b) => b[0].length - a[0].length).find(([to]) => loc.pathname === to || loc.pathname.startsWith(to + '/'))
  useTitle(`${here?.[1] ?? WS_LABEL[ws]} · ${WS_LABEL[ws]} workspace`)
  const who = ws === 'organizer' ? info?.organizer?.display_name : ws === 'vendor' ? info?.vendor?.business_name : ws === 'staff' ? info?.staff[0]?.organizer_name : 'StallSpot admin'
  const out = async () => { await signOut(); nav('/') }
  return (
    <div className="ws">
      <a href="#main" className="sr-only">Skip to content</a>
      <aside className="side-nav" aria-label={`${WS_LABEL[ws]} navigation`}>
        <Link to="/" className="logo" aria-label="StallSpot home"><BrandLogo variant="dark" height={42} /></Link>
        <p className="ws-label">{WS_LABEL[ws].toUpperCase()} WORKSPACE</p>
        {who && <p className="small" style={{ color: '#fff', fontWeight: 600, margin: '0 12px 8px' }}>{who}</p>}
        <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          {items.map(([to, l, ic, g]) => <Fragment key={to}>{g && <p className="nav-group">{g}</p>}<NavLink to={to} end={isEnd(to)} data-tour={`nav-${to}`} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={ic} size={20} />{l}</NavLink></Fragment>)}
        </nav>
        <div style={{ flex: 1 }} />
        <button className="btn btn-ghost" style={{ color: '#E7EAF1', justifyContent: 'flex-start' }} onClick={out}><Icon name="logout" size={20} />Sign out</button>
      </aside>
      <div className="ws-main">
        <header className="ws-top">
          <Link to="/" className="logo show-sm" aria-label="StallSpot home"><BrandLogo height={38} /></Link>
          <span className="hide-sm small muted">{WS_LABEL[ws]} workspace{who ? ` · ${who}` : ''}</span>
          <div className="row"><TourButton /><WorkspaceSwitch /><Bell /></div>
        </header>
        <main id="main"><Page>{children}</Page></main>
      </div>
      <nav className="tabbar" aria-label={`${WS_LABEL[ws]} navigation`}>
        {items.slice(0, 4).map(([to, l, ic]) => <NavLink key={to} to={to} end={isEnd(to)} data-tour={`nav-${to}`} className={({ isActive }) => (isActive ? 'active' : '')}><Icon name={ic} size={22} />{short(l)}</NavLink>)}
        <a href="#more" data-tour="nav-more" aria-expanded={menu} onClick={e => { e.preventDefault(); setMenu(m => !m) }}><Icon name="list" size={22} />More</a>
      </nav>
      {menu && (
        <div className="panel" role="dialog" aria-label="More" style={{ position: 'fixed', top: 'auto', bottom: 92, right: 10, left: 10, width: 'auto' }}>
          <nav className="stack" style={{ gap: 4 }}>
            {items.slice(4).map(([to, l, ic, g]) => <Fragment key={to}>{g && <p className="nav-group">{g}</p>}<Link to={to} className="btn btn-ghost" style={{ justifyContent: 'flex-start' }}><Icon name={ic} />{l}</Link></Fragment>)}
            <button className="btn btn-ghost" style={{ justifyContent: 'flex-start' }} onClick={out}><Icon name="logout" />Sign out</button>
          </nav>
        </div>
      )}
    </div>
  )
}

/** Notification links point at sections; map them onto this app's routes. */
function routeFor(link: string) {
  if (link.startsWith('/organizer/leads')) return '/organizer/leads'
  if (link.startsWith('/organizer/bookings')) return '/organizer/bookings'
  if (link.startsWith('/organizer/assistance')) return '/organizer/help'
  if (link.startsWith('/organizer/subscription') || link === '/organizer') return '/organizer'
  if (link.startsWith('/staff')) return '/staff'
  if (link.startsWith('/help')) return link
  if (link.startsWith('/admin/support/') || link.startsWith('/admin/sales/') || link.startsWith('/admin/customers/')) return link
  if (link.startsWith('/admin')) return '/admin/organizers'
  if (link.startsWith('/vendor/assistance') || link.startsWith('/vendor/help')) return '/vendor/help'
  if (link.startsWith('/vendor')) return '/vendor'
  return '/'
}

/** Route guard: the UI check is convenience; the database enforces the real rule. */
function Need({ ws, children }: { ws: Workspace; children: ReactNode }) {
  const { ready, session, available, current, setCurrent } = useSession()
  const loc = useLocation()
  useEffect(() => { if (available.includes(ws) && current !== ws) setCurrent(ws) }, [ws, available, current, setCurrent])
  // Founders' own visits stay out of the visit counts on this device (read in main.tsx).
  useEffect(() => { if (ws === 'admin' && available.includes('admin')) { try { localStorage.setItem('stallspot.notrack', '1') } catch { /* storage blocked */ } } }, [ws, available])
  if (!ready) return <div className="page"><Loading /></div>
  if (!session) return <Navigate to={ws === 'admin' ? '/admin/login' : `/signin?next=${encodeURIComponent(loc.pathname)}`} replace />
  if (!available.includes(ws)) {
    return (
      <PublicShell><div className="page">
        <h1>No access</h1>
        <p className="muted">{ws === 'admin' ? 'This area is for StallSpot admins only.' : ws === 'staff' ? 'You haven’t been added as event staff yet.' : `You don’t have a ${WS_LABEL[ws].toLowerCase()} workspace yet.`}</p>
        {(ws === 'vendor' || ws === 'organizer') && <Link className="btn btn-primary" to="/start" style={{ alignSelf: 'flex-start' }}>Set it up</Link>}
      </div></PublicShell>
    )
  }
  return <>{children}</>
}

function Setup() {
  return (
    <div className="page" style={{ maxWidth: 640 }}>
      <BrandLogo height={44} />
      <h1>Connect to Supabase</h1>
      <p>Copy <code>.env.example</code> to <code>.env</code> and set <code>VITE_SUPABASE_ANON_KEY</code> to the publishable key from Supabase Dashboard → Project Settings → API Keys. Then restart <code>npm run dev</code>.</p>
      <p className="muted small">Never use the service-role key in this app.</p>
    </div>
  )
}

export default function App() {
  if (!isConfigured) return <Setup />
  return (
    <ToastProvider>
      <SessionProvider>
        <BrowserRouter>
          <TourProvider>
          <LegalGate />
          <ConnectionBanner />
          <ScrollManager />
          <Routes>
            <Route path="/admin/login" element={<AdminLogin />} />
            <Route path="/" element={<PublicShell><Home /></PublicShell>} />
            <Route path="/explore" element={<PublicShell><Explore /></PublicShell>} />
            <Route path="/saved" element={<PublicShell><Explore savedOnly /></PublicShell>} />
            <Route path="/e/:slug" element={<PublicShell><EventPage /></PublicShell>} />
            <Route path="/signin" element={<PublicShell><AuthPage mode="signin" /></PublicShell>} />
            <Route path="/signup" element={<PublicShell><AuthPage mode="signup" /></PublicShell>} />
            <Route path="/reset-password" element={<PublicShell><ResetPassword /></PublicShell>} />
            <Route path="/v/:handle" element={<PublicShell><BrandPage /></PublicShell>} />
            <Route path="/claim/:token" element={<PublicShell><ClaimPage /></PublicShell>} />
            <Route path="/support" element={<PublicShell><SupportPage /></PublicShell>} />
            <Route path="/verify" element={<PublicShell><VerifyPage /></PublicShell>} />
            <Route path="/verify/:code" element={<PublicShell><VerifyPage /></PublicShell>} />
            <Route path="/start" element={<PublicShell><Start /></PublicShell>} />
            <Route path="/legal" element={<PublicShell><LegalIndex /></PublicShell>} />
            <Route path="/legal/:doc" element={<PublicShell><LegalPage /></PublicShell>} />
            <Route path="/family" element={<PublicShell><FamilyHub /></PublicShell>} />
            <Route path="/family/:key" element={<PublicShell><FamilyPage /></PublicShell>} />
            <Route path="/help" element={<PublicShell><HelpPage /></PublicShell>} />
            <Route path="/delete-account" element={<PublicShell><DeleteAccountPage /></PublicShell>} />
            <Route path="/vendor" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorActivity /></WorkspaceShell></Need>} />
            <Route path="/vendor/requests" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorActivity section="requests" /></WorkspaceShell></Need>} />
            <Route path="/vendor/bookings" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorActivity section="bookings" /></WorkspaceShell></Need>} />
            <Route path="/vendor/payments" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorActivity section="payments" /></WorkspaceShell></Need>} />
            <Route path="/vendor/help" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorActivity section="help" /></WorkspaceShell></Need>} />
            <Route path="/vendor/help/:eventId" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorHelp /></WorkspaceShell></Need>} />
            <Route path="/vendor/brand" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><BrandEditor /></WorkspaceShell></Need>} />
            <Route path="/vendor/profile" element={<Need ws="vendor"><WorkspaceShell ws="vendor"><VendorProfile /></WorkspaceShell></Need>} />
            <Route path="/organizer" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgOverview /></WorkspaceShell></Need>} />
            <Route path="/organizer/events" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgEvents /></WorkspaceShell></Need>} />
            <Route path="/organizer/events/:id" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgEventEditor /></WorkspaceShell></Need>} />
            <Route path="/organizer/vendors" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><FindVendors /></WorkspaceShell></Need>} />
            <Route path="/organizer/leads" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgLeads /></WorkspaceShell></Need>} />
            <Route path="/organizer/bookings" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgBookings /></WorkspaceShell></Need>} />
            <Route path="/organizer/payments" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgPayments /></WorkspaceShell></Need>} />
            <Route path="/organizer/plans" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgPlans /></WorkspaceShell></Need>} />
            <Route path="/organizer/analytics" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgAnalytics /></WorkspaceShell></Need>} />
            <Route path="/organizer/help" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgHelp /></WorkspaceShell></Need>} />
            <Route path="/organizer/staff" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgStaff /></WorkspaceShell></Need>} />
            <Route path="/organizer/settings" element={<Need ws="organizer"><WorkspaceShell ws="organizer"><OrgSettings /></WorkspaceShell></Need>} />
            <Route path="/staff" element={<Need ws="staff"><WorkspaceShell ws="staff"><StaffHome /></WorkspaceShell></Need>} />
            <Route path="/admin" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminOverview /></WorkspaceShell></Need>} />
            <Route path="/admin/organizers" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminOrganizers /></WorkspaceShell></Need>} />
            <Route path="/admin/customers" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminCustomers /></WorkspaceShell></Need>} />
            <Route path="/admin/customers/:id" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminCustomer /></WorkspaceShell></Need>} />
            <Route path="/admin/support" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminSupport /></WorkspaceShell></Need>} />
            <Route path="/admin/support/:id" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminTicket /></WorkspaceShell></Need>} />
            <Route path="/admin/sales" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminSales /></WorkspaceShell></Need>} />
            <Route path="/admin/sales/:id" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminLead /></WorkspaceShell></Need>} />
            <Route path="/admin/setup" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminSetup /></WorkspaceShell></Need>} />
            <Route path="/admin/setup/:id" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminSetupEvent /></WorkspaceShell></Need>} />
            <Route path="/admin/plans" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminPlans /></WorkspaceShell></Need>} />
            <Route path="/admin/payments" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminPlanPayments /></WorkspaceShell></Need>} />
            <Route path="/admin/reports" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminReports /></WorkspaceShell></Need>} />
            <Route path="/admin/audit" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminAudit /></WorkspaceShell></Need>} />
            <Route path="/admin/family" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminFamily /></WorkspaceShell></Need>} />
            <Route path="/admin/outreach" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminOutreach /></WorkspaceShell></Need>} />
            <Route path="/admin/brands" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminBrands /></WorkspaceShell></Need>} />
            <Route path="/admin/partners" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminPartners /></WorkspaceShell></Need>} />
            <Route path="/admin/team" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminTeam /></WorkspaceShell></Need>} />
            <Route path="/admin/settings" element={<Need ws="admin"><WorkspaceShell ws="admin"><AdminSettings /></WorkspaceShell></Need>} />
            <Route path="*" element={<PublicShell><NotFound /></PublicShell>} />
          </Routes>
          <AssistantLauncher />
          <CityPicker />
          </TourProvider>
        </BrowserRouter>
      </SessionProvider>
    </ToastProvider>
  )
}
