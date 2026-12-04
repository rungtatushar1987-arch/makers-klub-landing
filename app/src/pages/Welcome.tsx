import { useNavigate } from 'react-router-dom'
import AboutYouForm from '../components/AboutYouForm'
import { useKlub } from '../KlubContext'

// The first screen after signing up. Everything here can be skipped and changed later in the profile.
export default function Welcome() {
  const navigate = useNavigate()
  const { loading } = useKlub()
  const home = () => navigate('/home', { replace: true })

  return (
    <main className="ay-page">
      <div className="ay-page-inner">
        <h1>Tell us about yourself</h1>
        <p className="ay-note">Answer once. We’ll use it to recommend people and events, and you can change it in your profile.</p>
        {/* Answers hang off the profile record, which is created while this loads. */}
        {loading ? <p className="ay-note" role="status">Setting up your account…</p> : <AboutYouForm onSaved={home} onSkip={home} />}
      </div>
    </main>
  )
}
