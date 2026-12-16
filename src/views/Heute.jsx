import { useState } from 'react'
import Icon from '../Icon'
import { gruss } from '../lib/zeit'
import { probemodus } from '../lib/supabase'

export default function Heute({ app }) {
  const { eintraege, name, setName, gehe } = app
  const [entwurf, setEntwurf] = useState('')
  const [fragNicht, setFragNicht] = useState(() => localStorage.getItem('nachklang-name-gefragt') === '1')
  const offen = eintraege.filter(e => e.status === 'unverarbeitet')
    .sort((a, b) => a.erstellt_am.localeCompare(b.erstellt_am))
  const offenText = offen.length === 1
    ? `Ein ${offen[0].erfasst_als === 'Dokument' ? 'Dokument' : 'Foto'} wartet noch auf deinen Satz`
    : 'Ein paar Dinge warten noch auf deinen Satz'

  return (
    <>
      <div className="oben">
        <p className="marke" aria-label="Nachklang"><i className="gf-shape gf-shape--kreis" /><i className="gf-shape gf-shape--dreieck" /><i className="gf-shape gf-shape--quadrat" /><b aria-hidden="true">nachklang</b></p>
        <button className="icon-btn" aria-label="Einstellungen" onClick={() => gehe('einstellungen')}><Icon name="einstellungen" /></button>
      </div>
      <h1 style={{ margin: '28px 0 8px' }}>{gruss(name)}</h1>
      <p className="muted" style={{ fontSize: 16 }}>Was klingt bei dir gerade nach?</p>

      {!name && !fragNicht && (
        <form className="hinweis" onSubmit={ev => { ev.preventDefault(); if (entwurf.trim()) setName(entwurf.trim()) }}>
          <label htmlFor="name" style={{ marginTop: 0 }}>Wie soll ich dich nennen?</label>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input id="name" value={entwurf} onChange={e => setEntwurf(e.target.value)} autoComplete="given-name" />
            <button className="pri">Gut</button>
          </div>
          <button type="button" className="leise" onClick={() => { localStorage.setItem('nachklang-name-gefragt', '1'); setFragNicht(true) }}>Lieber nicht</button>
        </form>
      )}

      <div className="zentriert" style={{ padding: '32px 0 8px' }}>
        <button className="pri mic" aria-label="Aufnehmen und erzählen" onClick={() => gehe('festhalten?modus=Sprechen&los=1')}>
          <Icon name="mic" size={38} />
        </button>
        <p className="muted" style={{ margin: '12px 0 22px' }}>Tippen und erzählen</p>
        <div className="arten">
          {['Schreiben', 'Link', 'Foto', 'Dokument'].map(m => (
            <button key={m} onClick={() => gehe(`festhalten?modus=${m}`)}>
              <span className="kreis"><Icon name={m} /></span>{m}
            </button>
          ))}
        </div>
      </div>

      <p className="serif zentriert" style={{ color: 'var(--soft)', fontSize: 17, margin: '36px 8px 0' }}>
        Hier taucht bald ab und zu ein alter Gedanke von dir auf.
      </p>

      {offen.length > 0 && (
        <button className="leise breit" style={{ marginTop: 16 }} onClick={() => gehe(`eintrag/${offen[0].id}/bearbeiten`)}>
          {offenText}
        </button>
      )}
      {probemodus && (
        <p className="note">Probemodus: Deine Einträge bleiben nur auf diesem Gerät, Claude ist noch nicht verbunden.</p>
      )}
    </>
  )
}
