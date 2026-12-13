// Sample-data mode for local development only: open the app with ?sample=1 (and ?sample=0 to switch it off).
// It is always false in a production build, and it never reads or writes the database.
const KEY = 'mk_sample'

// Called once as the app starts, so the flag is kept even if the page redirects to sign-in first.
export function captureSampleFlag() {
  if (!import.meta.env.DEV) return
  const q = new URLSearchParams(window.location.search).get('sample')
  try {
    if (q === '1') localStorage.setItem(KEY, '1')
    if (q === '0') localStorage.removeItem(KEY)
  } catch { /* storage blocked: sample mode just stays off */ }
}

export function sampleOn(): boolean {
  if (!import.meta.env.DEV) return false
  try { return localStorage.getItem(KEY) === '1' } catch { return false }
}
