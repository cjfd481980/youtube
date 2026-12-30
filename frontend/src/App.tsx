import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import DashboardLayout from './layouts/DashboardLayout' // Changed from './layouts/DashboardLayout'
import { supabase } from './lib/supabase'
import AuthForm from './components/Auth/AuthForm';
import Investigation from './pages/NicheHunter/Investigation';
import Results from './pages/NicheHunter/Results';
import VideoAnalysis from './pages/ReverseEngineer/VideoAnalysis'; // New import
import ScriptEditor from './pages/Automation/ScriptEditor';
import TimelineEditor from './pages/Automation/TimelineEditor';
import Projects from './pages/Dashboard/Projects';

function App() {
  const [session, setSession] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-primary"></div>
      </div>
    )
  }

  return (
    <Router>
      <Routes>
        <Route
          path="/login"
          element={!session ? <AuthForm type="login" /> : <Navigate to="/" />}
        />
        <Route
          path="/signup"
          element={!session ? <AuthForm type="signup" /> : <Navigate to="/" />}
        />
        <Route
          element={session ? <DashboardLayout /> : <Navigate to="/login" />}
        >
          <Route path="/" element={<Navigate to="/niches" replace />} />
          <Route path="/niches" element={<Investigation />} />
          <Route path="/niches/results" element={<Results />} />
          <Route path="/automation" element={<ScriptEditor />} />
          <Route path="/automation/timeline/:project_id" element={<TimelineEditor />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/automation/analysis" element={<VideoAnalysis videoId="" onClose={() => { }} />} />
          <Route path="/settings" element={<div>Settings (Coming Soon)</div>} />
        </Route>
      </Routes>
    </Router>
  )
}

export default App
