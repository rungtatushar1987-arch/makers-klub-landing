import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@clerk/clerk-react'
import { KlubProvider } from './KlubContext'
import TopBar from './components/TopBar'
import Dashboard from './pages/Dashboard'
import Members from './pages/Members'
import Hosts from './pages/Hosts'
import { EventModal } from './components/EventDetails'
import Profile from './pages/Profile'
import Login from './pages/Login'
import Signup from './pages/Signup'
import Admin from './pages/Admin'
import EventRoom from './pages/EventRoom'
import OnboardingWizard from './pages/OnboardingWizard'
import Welcome from './pages/Welcome'

// The Events page is gone: old links land on Home, with the event's details open if the link named one.
function OldEventsLink() {
  const { search } = useLocation()
  return <Navigate to={`/home${search}`} replace />
}

function AppShell() {
  return (
    <div className="mkw">
      <TopBar />
      <main className="mkw-main">
        <Outlet />
      </main>
      <EventModal />
    </div>
  )
}

function ProtectedLayout() {
  const { isSignedIn, isLoaded } = useAuth()
  if (!isLoaded) return null
  if (!isSignedIn) return <Navigate to="/login" replace />

  return (
    <KlubProvider>
      <Outlet />
    </KlubProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login"    element={<Login />} />
        <Route path="/signup/*" element={<Signup />} />
        <Route element={<ProtectedLayout />}>
          {/* Profile-completion wizard — reached on demand from the Profile page, not gated */}
          <Route path="/onboarding" element={<OnboardingWizard />} />
          <Route path="/welcome" element={<Welcome />} />

          <Route element={<AppShell />}>
            <Route path="/home"    element={<Dashboard />} />
            <Route path="/events"  element={<OldEventsLink />} />
            <Route path="/events/:eventId/room" element={<EventRoom />} />
            <Route path="/network" element={<Members />} />
            <Route path="/hosts" element={<Hosts />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/admin"   element={<Admin />} />
          </Route>
        </Route>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
