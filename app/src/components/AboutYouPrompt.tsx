import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSession, useUser } from '@clerk/clerk-react'
import { isAnswered, loadAnswers } from '../about'
import './AboutYou.css'

const dismissedKey = (id: string) => `mk_about_prompt_dismissed_${id}`
function wasDismissed(id: string) { try { return !!localStorage.getItem(dismissedKey(id)) } catch { return false } }

// Shown on Home to members who haven't answered all three questions. Stays hidden if their answers can't be read.
export default function AboutYouPrompt() {
  const { user } = useUser()
  const { session } = useSession()
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!user || !session || wasDismissed(user.id)) return
    let stale = false
    session.getToken()
      .then(token => loadAnswers(user.id, token))
      .then(r => { if (!stale) setShow(!isAnswered(r)) })
      .catch(() => {})
    return () => { stale = true }
  }, [user?.id, session?.id])

  if (!show || !user) return null
  function dismiss() {
    try { localStorage.setItem(dismissedKey(user!.id), '1') } catch { /* it just shows again next time */ }
    setShow(false)
  }
  return (
    <section className="ay-prompt" aria-labelledby="ay-prompt-h">
      <div>
        <h2 id="ay-prompt-h">Tell us about yourself</h2>
        <p>Three quick questions: what you do, what you’re looking for and your links.</p>
      </div>
      <Link className="mk-btn mk-btn-primary" to="/profile">Answer now</Link>
      <button type="button" className="ay-skip" onClick={dismiss}>Not now</button>
    </section>
  )
}
