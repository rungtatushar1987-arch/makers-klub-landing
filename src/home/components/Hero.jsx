import { useEffect, useState } from 'react'
import './Hero.css'
import { CTA_URL, CTA_LABEL, HERO_SUBHEAD } from '../content'

const HERO_WORDS = ['freelancers', 'solopreneurs', 'tech founders']

export default function Hero() {
  const [i, setI] = useState(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = setInterval(() => setI(n => (n + 1) % HERO_WORDS.length), 2600)
    return () => clearInterval(t)
  }, [])

  return (
    <section className="sc-hero">
      <div className="sc-hero-bg" />
      <div className="sc-hero-content">
        <h1>
          Helping{' '}
          <em className="sc-hero-rotor">
            {HERO_WORDS.map((w, n) => (
              <span
                key={w}
                className={n === i ? 'is-active' : ''}
                aria-hidden={n === i ? undefined : 'true'}
              >
                {w}
              </span>
            ))}
          </em>{' '}
          to run and grow their business
        </h1>

        <p className="sc-hero-desc">{HERO_SUBHEAD}</p>

        <div className="sc-hero-actions">
          <a href={CTA_URL} target="_blank" rel="noopener noreferrer" className="btn-solid">
            {CTA_LABEL} →
          </a>
          <a href="/freelancer-quiz" target="_blank" rel="noopener noreferrer" className="btn-ghost">
            Are you ready to freelance? Take the quiz →
          </a>
        </div>

        <p className="sc-hero-note">Free to join.</p>
      </div>

      <div className="sc-hero-scroll">
        <div className="sc-hero-scroll-arrow">↓</div>
        Scroll
      </div>
    </section>
  )
}
