import { useState } from 'react'
import { sb } from '../lib/supabase'

export default function Anmelden() {
  const [mail, setMail] = useState('')
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState('mail')
  const [meldung, setMeldung] = useState('')

  async function senden(ev) {
    ev.preventDefault()
    setMeldung('')
    const { error } = await sb.auth.signInWithOtp({
      email: mail.trim(),
      options: { emailRedirectTo: location.origin + location.pathname },
    })
    if (error) setMeldung('Das hat nicht geklappt. Stimmt die Adresse? Sonst versuch es gleich nochmal.')
    else setPhase('code')
  }

  async function pruefen(ev) {
    ev.preventDefault()
    const { error } = await sb.auth.verifyOtp({ email: mail.trim(), token: code.trim(), type: 'email' })
    if (error) setMeldung('Der Code passt nicht oder ist abgelaufen.')
  }

  return (
    <main style={{ paddingTop: 72 }}>
      <p className="marke" aria-label="Nachklang"><i className="gf-shape gf-shape--kreis" /><i className="gf-shape gf-shape--dreieck" /><i className="gf-shape gf-shape--quadrat" /><b aria-hidden="true">nachklang</b></p>
      <h1 style={{ marginTop: 24 }}>Schön, dass du da bist.</h1>
      {phase === 'mail' ? (
        <form onSubmit={senden}>
          <p className="muted">Ich schicke dir einen Link per E-Mail. Kein Passwort nötig.</p>
          <label htmlFor="mail">Deine E-Mail-Adresse</label>
          <input id="mail" type="email" required autoComplete="email" value={mail} onChange={e => setMail(e.target.value)} />
          <button className="pri breit" style={{ marginTop: 20 }}>Link schicken</button>
        </form>
      ) : (
        <form onSubmit={pruefen}>
          <p>Schau in dein Postfach und tipp auf den Link. Danach bist du hier angemeldet.</p>
          <p className="muted">Falls die Mail einen Code enthält, kannst du ihn auch hier eingeben.</p>
          <label htmlFor="code">Code aus der Mail</label>
          <input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e => setCode(e.target.value)} />
          <button className="breit" style={{ marginTop: 16 }} disabled={code.trim().length < 6}>Anmelden</button>
          <button type="button" className="leise breit" onClick={() => setPhase('mail')}>Andere Adresse</button>
        </form>
      )}
      {meldung && <p className="fehler" role="alert" style={{ marginTop: 16 }}>{meldung}</p>}
    </main>
  )
}
