import { useCallback, useEffect, useMemo, useState } from 'react'
import { sb, probemodus } from './lib/supabase'
import { gecacht, ausstehend, ladeEintraege, sendeAusstehende, ki, claudeGemerkt, pruefeClaude } from './lib/daten'
import Icon from './Icon'
import Heute from './views/Heute'
import Festhalten from './views/Festhalten'
import Eintrag from './views/Eintrag'
import Bearbeiten from './views/Bearbeiten'
import Suche from './views/Suche'
import Bald from './views/Bald'
import Merkliste from './views/Merkliste'
import Einstellungen from './views/Einstellungen'
import Anmelden from './views/Anmelden'
import Anreichern from './views/Anreichern'

const NAV = [
  ['heute', 'Heute'], ['festhalten', 'Festhalten'], ['merkliste', 'Merkliste'], ['suche', 'Suche'], ['rueckblick', 'Rückblick'],
]
const BALD = new Set(['rueckblick'])

function leseRoute() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''))
  const [pfad, query = ''] = h.split('?')
  return { teile: (pfad || 'heute').split('/'), q: Object.fromEntries(new URLSearchParams(query)) }
}

export default function App() {
  const [route, setRoute] = useState(leseRoute)
  const [session, setSession] = useState(probemodus ? 'probe' : undefined)
  const [eintraege, setEintraege] = useState(() => [...ausstehend(), ...gecacht()])
  const [name, setNameState] = useState(() => localStorage.getItem('nachklang-name') || '')
  const [laedt, setLaedt] = useState(false)
  // Claude ist optional. true, sobald in Supabase ein Schlüssel hinterlegt ist.
  const [claude, setClaude] = useState(claudeGemerkt)
  const claudePruefen = useCallback(async () => { const b = await pruefeClaude(); setClaude(b); return b }, [])

  useEffect(() => {
    const f = () => { setRoute(leseRoute()); window.scrollTo(0, 0) }
    addEventListener('hashchange', f)
    return () => removeEventListener('hashchange', f)
  }, [])

  const gehe = useCallback((pfad, ersetzen = false) => {
    const ziel = '#/' + pfad
    if (ersetzen) { history.replaceState(null, '', ziel); setRoute(leseRoute()); window.scrollTo(0, 0) }
    else location.hash = ziel
  }, [])

  // Anmeldung
  useEffect(() => {
    if (!sb) return
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const n = session && session !== 'probe' ? session.user?.user_metadata?.name : null
    if (n) { setNameState(n); localStorage.setItem('nachklang-name', n) }
  }, [session])

  const setName = useCallback(async n => {
    setNameState(n)
    localStorage.setItem('nachklang-name', n)
    if (sb && session && session !== 'probe') await sb.auth.updateUser({ data: { name: n } })
  }, [session])

  const ersetze = useCallback(e => setEintraege(l => l.some(x => x.id === e.id) ? l.map(x => x.id === e.id ? { ...x, ...e } : x) : [e, ...l]), [])
  const entferne = useCallback(id => setEintraege(l => l.filter(x => x.id !== id)), [])

  // Quelle im Hintergrund lesen lassen. Der Eintrag ist da schon gespeichert.
  const anreichern = useCallback(async e => {
    if (probemodus || !claude || e.id.startsWith('lokal-')) return
    ersetze({ ...e, quellen_status: 'offen' })
    const r = await ki('anreichern', { eintrag_id: e.id })
    if (r?.eintrag) ersetze({ ...r.eintrag, anhaenge: e.anhaenge })
    else ersetze({ ...e, quellen_status: 'fehler', quellen_hinweis: 'Das Auslesen hat gerade nicht geklappt. Du kannst es später noch einmal versuchen.' })
  }, [ersetze, claude])

  // Laden und Synchronisieren
  const neuLaden = useCallback(async () => {
    if (!session) return
    setLaedt(true)
    try {
      const nachgereicht = navigator.onLine ? await sendeAusstehende() : []
      const liste = await ladeEintraege()
      setEintraege([...ausstehend(), ...liste])
      // Offline Festgehaltenes jetzt auch von Claude lesen lassen.
      for (const { neu } of nachgereicht) anreichern(neu)
    } catch (err) {
      console.warn('Laden nicht möglich, zeige gespeicherte Einträge.', err)
    } finally {
      setLaedt(false)
    }
  }, [session, anreichern])

  // Einmal nach der Anmeldung nachsehen, ob Claude eingerichtet ist.
  useEffect(() => { if (session && session !== 'probe') claudePruefen() }, [session, claudePruefen])

  useEffect(() => {
    neuLaden()
    const sichtbar = () => document.visibilityState === 'visible' && neuLaden()
    addEventListener('online', neuLaden)
    document.addEventListener('visibilitychange', sichtbar)
    return () => { removeEventListener('online', neuLaden); document.removeEventListener('visibilitychange', sichtbar) }
  }, [neuLaden])


  const app = useMemo(() => ({
    eintraege, setEintraege, ersetze, entferne, anreichern, neuLaden, laedt, name, setName, gehe, session, claude, claudePruefen,
  }), [eintraege, ersetze, entferne, anreichern, neuLaden, laedt, name, setName, gehe, session, claude, claudePruefen])

  if (session === undefined) return <div className="app"><main /></div>
  if (!session) return <div className="app"><Anmelden /></div>

  const [seite, id, sub] = route.teile
  let inhalt
  if (seite === 'festhalten') inhalt = <Festhalten app={app} q={route.q} key={JSON.stringify(route.q)} />
  else if (seite === 'eintrag' && sub === 'bearbeiten') inhalt = <Bearbeiten app={app} id={id} key={id} />
  else if (seite === 'eintrag') inhalt = <Eintrag app={app} id={id} key={id} />
  else if (seite === 'suche') inhalt = <Suche app={app} q={route.q} />
  else if (seite === 'merkliste') inhalt = <Merkliste app={app} />
  else if (BALD.has(seite)) inhalt = <Bald seite={seite} />
  else if (seite === 'einstellungen') inhalt = <Einstellungen app={app} />
  else if (seite === 'anreichern') inhalt = <Anreichern app={app} />
  else inhalt = <Heute app={app} />

  const aktiv = seite === 'eintrag' ? null : seite === 'einstellungen' || seite === 'anreichern' ? null : (NAV.find(n => n[0] === seite)?.[0] || 'heute')

  return (
    <div className="app">
      <main>{inhalt}</main>
      <nav className="unten" aria-label="Hauptnavigation">
        {NAV.map(([k, t]) => (
          <button key={k} className={(k === aktiv ? 'an ' : '') + (BALD.has(k) ? 'bald' : '')}
            aria-current={k === aktiv ? 'page' : undefined} aria-label={t} title={t} onClick={() => gehe(k)}>
            <Icon name={k} size={22} />
          </button>
        ))}
      </nav>
    </div>
  )
}
