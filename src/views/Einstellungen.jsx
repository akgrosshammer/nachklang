import { useEffect, useState } from 'react'
import { sb, probemodus } from '../lib/supabase'
import { exportiere } from '../lib/export'
import { fuegeBeispieleEin, entferneBeispiele, vergissGeraetekopie } from '../lib/daten'
import { BEISPIELE } from '../lib/beispiele'

let installEvent = null
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e })

export default function Einstellungen({ app }) {
  const { eintraege, name, setName, gehe, neuLaden, session } = app
  const [n, setN] = useState(name)
  const [status, setStatus] = useState('')
  const [beschaeftigt, setBeschaeftigt] = useState(false)
  const [installierbar, setInstallierbar] = useState(Boolean(installEvent))
  const hatBeispiele = eintraege.some(e => e.erfasst_als === 'Beispiel')

  useEffect(() => {
    const f = () => setInstallierbar(true)
    addEventListener('beforeinstallprompt', f)
    return () => removeEventListener('beforeinstallprompt', f)
  }, [])

  async function mache(fn, fertig) {
    setBeschaeftigt(true); setStatus('')
    try { await fn(); setStatus(fertig) } catch (err) { console.error(err); setStatus('Das hat gerade nicht geklappt.') }
    setBeschaeftigt(false)
  }

  return (
    <>
      <button className="zurueck" onClick={() => history.length > 1 ? history.back() : gehe('heute')}>‹ Zurück</button>
      <h1 style={{ marginTop: 16 }}>Einstellungen</h1>

      <form onSubmit={ev => { ev.preventDefault(); mache(() => setName(n.trim()), 'Gemerkt.') }}>
        <label htmlFor="n">Wie soll ich dich nennen?</label>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input id="n" value={n} onChange={e => setN(e.target.value)} />
          <button disabled={beschaeftigt}>Speichern</button>
        </div>
      </form>

      <h2>Deine Daten</h2>
      <p className="muted">Alles, was du festgehalten hast, als ZIP: eine Markdown-Datei pro Eintrag, alles zusammen als JSON und deine Anhänge.</p>
      <button disabled={beschaeftigt || !eintraege.length} onClick={() => mache(() => exportiere(eintraege), 'Export ist fertig.')}>
        Alles exportieren
      </button>

      <h2>Beispiele</h2>
      {hatBeispiele ? (
        <>
          <p className="muted">Die fünf Beispieleinträge sind gerade dabei.</p>
          <button disabled={beschaeftigt} onClick={() => mache(async () => { await entferneBeispiele(eintraege); await neuLaden() }, 'Beispiele entfernt.')}>
            Beispiele entfernen
          </button>
        </>
      ) : (
        <>
          <p className="muted">Fünf Beispieleinträge zum Ausprobieren der Suche, z. B. „irgendwas mit Licht und müde“. Du kannst sie jederzeit wieder entfernen.</p>
          <button disabled={beschaeftigt} onClick={() => mache(async () => { await fuegeBeispieleEin(BEISPIELE); await neuLaden() }, 'Beispiele sind da.')}>
            Beispiele hinzufügen
          </button>
        </>
      )}

      {installierbar && (
        <>
          <h2>Auf den Startbildschirm</h2>
          <button onClick={async () => { installEvent?.prompt(); installEvent = null; setInstallierbar(false) }}>Nachklang installieren</button>
        </>
      )}

      {status && <p className="ok" role="status" style={{ marginTop: 16 }}>{status}</p>}

      {!probemodus && session && (
        <>
          <h2>Konto</h2>
          <p className="muted">Angemeldet als {session.user?.email}</p>
          <button onClick={async () => { await sb.auth.signOut(); vergissGeraetekopie(); app.setEintraege([]) }}>Abmelden</button>
        </>
      )}

      <p className="note">Nachklang · Version 1. Nur für dich, ohne Tracker und ohne Werbung.</p>
    </>
  )
}
