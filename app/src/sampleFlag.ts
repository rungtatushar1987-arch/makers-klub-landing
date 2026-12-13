// Sample-data mode for local development only: open the app with ?sample=1 (and ?sample=0 to switch it off).
// It is always false in a production build, and it never reads or writes the database.
export function sampleOn(): boolean {
  if (!import.meta.env.DEV) return false
  const q = new URLSearchParams(window.location.search).get('sample')
  try {
    if (q === '1') sessionStorage.setItem('mk_sample', '1')
    if (q === '0') sessionStorage.removeItem('mk_sample')
    return sessionStorage.getItem('mk_sample') === '1'
  } catch { return q === '1' }
}
