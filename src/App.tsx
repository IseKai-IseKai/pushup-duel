import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { isSupabaseConfigured } from './lib/supabase'
import AppShell from './components/AppShell'
import SplashScreen from './components/SplashScreen'
import ConfigNeeded from './components/ConfigNeeded'
import { Spinner } from './components/ui'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'

// Secondary screens are code-split so the landing view (Home) stays light —
// this keeps recharts (History) and the video/review code out of the entry chunk.
const Record = lazy(() => import('./pages/Record'))
const History = lazy(() => import('./pages/History'))
const Settings = lazy(() => import('./pages/Settings'))
const Review = lazy(() => import('./pages/Review'))
const Banter = lazy(() => import('./pages/Banter'))

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Spinner size={28} />
    </div>
  )
}

export default function App() {
  const { loading, session, profile } = useAuth()
  const location = useLocation()

  // Phase 0: app can't function without Supabase keys — show setup help.
  if (!isSupabaseConfigured) return <ConfigNeeded />

  if (loading) return <SplashScreen />

  // Not signed in → only the login screen is reachable.
  if (!session) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace state={{ from: location }} />} />
      </Routes>
    )
  }

  // Signed in but no profile yet → force onboarding.
  if (!profile) {
    return (
      <Routes>
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="*" element={<Navigate to="/onboarding" replace />} />
      </Routes>
    )
  }

  // Full app.
  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Home />} />
          <Route path="/banter" element={<Banter />} />
          <Route path="/record" element={<Record />} />
          <Route path="/history" element={<History />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        {/* Review is full-screen (no bottom nav) */}
        <Route path="/review/:sessionId" element={<Review />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route path="/onboarding" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
