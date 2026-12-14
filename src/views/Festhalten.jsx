import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../Icon'
import { erstelleEintrag, ki } from '../lib/daten'
import { useSprache, spracheMoeglich } from '../lib/sprache'
import { verkleinereFoto, textAusDokument } from '../lib/dateien'
import { suche } from '../lib/suche'
import { gecachteMerkliste, wurdeEintrag } from '../lib/merkliste'

const MODI = ['Sprechen', 'Schreiben', 'Link', 'Foto', 'Dokument']
export const ARTEN = ['Buch', 'Artikel', 'Film', 'Podcast']

export function ArtWahl({ art, setArt }) {
  return (
    <div className="row klein" style={{ marginTop: 8, gap: 6 }} role="group" aria-label="Art">
      {ARTEN.map(a => (
        <button type="button" key={a} aria-pressed={art === a} className={art === a ? 'pri' : ''}
          onClick={() => setArt(art === a ? 'Sonstiges' : a)}>{a}</button>
      ))}
    </div>
  )
}

// Sanfte Anstöße fürs Erzählen und Schreiben. Alles freiwillig: Wer gleich loslegen mag, übersieht sie einfach.
const FRAGEN = [
  { frage: 'Worum ging’s, in einem Satz?', anfang: 'Im Kern geht es darum, ' },
  { frage: 'Was hat dich überrascht?', anfang: 'Überrascht hat mich, ' },
  { frage: 'Was hat das mit dir zu tun?', anfang: 'Für mich heißt das: ' },
]

function Fragen() {
  return (
    <div className="fragen" aria-label="Wenn du magst, entlang dieser Fragen">
      <p className="muted" style={{ margin: 0 }}>Wenn du magst, entlang dieser Fragen:</p>
      <ul>{FRAGEN.map(f => <li key={f.frage}>{f.frage}</li>)}</ul>
    </div>
  )
}

function Anstoesse({ worte, setWorte, feld }) {
  function nimm(anfang) {
    setWorte(w => (w.trim() ? w.trimEnd() + '\n\n' : '') + anfang)
    setTimeout(() => {
      const t = document.getElementById(feld)
      if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length) }
    }, 0)
  }
  const offen = FRAGEN.filter(f => !worte.includes(f.anfang.trim()))
  if (!offen.length) return null
  return (
    <div className="row klein anstoesse" role="group" aria-label="Anstöße zum Schreiben">
      <span className="muted">Anstoß gefällig?</span>
      {offen.map(f => <button type="button" key={f.frage} onClick={() => nimm(f.anfang)}>{f.frage}</button>)}
    </div>
  )
}

function host(url) {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' }
}

export default function Festhalten({ app, q }) {
  const { eintraege, ersetze, anreichern, gehe, claude } = app
  // Von der Merkliste: Titel, Art, Autor und Link sind schon da.
  const [merk, setMerk] = useState(() => (q.merk && gecachteMerkliste().find(m => m.id === q.merk)) || null)
  const [modus, setModus] = useState(MODI.includes(q.modus) ? q.modus : merk ? (merk.url ? 'Link' : 'Schreiben') : 'Sprechen')
  const [titel, setTitel] = useState(q.titel || merk?.titel || '')
  const [art, setArt] = useState(merk?.art || 'Sonstiges')
  const [autor, setAutor] = useState(merk?.autor_oder_quelle || '')
  const [worte, setWorte] = useState('')
  const [url, setUrl] = useState(merk?.url || '')
  const [kernsatz, setKernsatz] = useState('')
  const [ueberraschung, setUeberraschung] = useState('')
  const [kontext, setKontext] = useState('')
  const [datei, setDatei] = useState(null)
  const [dateiText, setDateiText] = useState('')
  const [vorschlag, setVorschlag] = useState('')
  const [speichert, setSpeichert] = useState(false)
  const [meldung, setMeldung] = useState(null)
  const [ahnlich, setAhnlich] = useState(null)
  const dateiRef = useRef(null)

  const sprache = useSprache(t => setWorte(w => (w ? w.trimEnd() + ' ' : '') + t))
  const hattePause = useRef(false)

  // Vom Mikrofon-Button auf "Heute": direkt losnehmen. Bei Foto/Dokument direkt die Auswahl öffnen.
  useEffect(() => {
    if (q.los && modus === 'Sprechen' && spracheMoeglich) sprache.start()
    if (q.modus === 'Foto' || q.modus === 'Dokument') setTimeout(() => dateiRef.current?.click(), 50)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Nach dem Sprechen: Claude schlägt Titel und Kernsatz vor (nur in leere Felder, alles änderbar).
  useEffect(() => {
    if (sprache.hoert) { hattePause.current = true; return }
    if (!hattePause.current || worte.trim().length < 40 || !claude) return
    hattePause.current = false
    let ab = false
    const gesendet = worte
    setVorschlag('Claude hört nach …')
    ki('vorschlag', { text: gesendet, titel }).then(r => {
      if (ab) return
      if (!r || r.fehler) { setVorschlag(''); return }
      if (r.titel) setTitel(t => t || r.titel)
      if (r.art && r.art !== 'Sonstiges') setArt(a => a === 'Sonstiges' ? r.art : a)
      if (r.autor_oder_quelle) setAutor(a => a || r.autor_oder_quelle)
      if (r.kernsatz) setKernsatz(k => k || r.kernsatz)
      // Nur ersetzen, wenn du in der Zwischenzeit nichts weiter geschrieben oder gesprochen hast.
      if (r.text_geglaettet) setWorte(w => w === gesendet ? r.text_geglaettet : w)
      setVorschlag('Claude hat Titel und Kernsatz vorgeschlagen. Ändere ruhig, was nicht passt.')
    })
    return () => { ab = true }
  }, [sprache.hoert]) // eslint-disable-line react-hooks/exhaustive-deps

  // "Schon mal ähnlich gedacht"
  const suchtext = `${worte} ${kernsatz} ${ueberraschung}`
  useEffect(() => {
    const t = setTimeout(() => {
      if (suchtext.trim().length < 25) return setAhnlich(null)
      const r = suche(eintraege, suchtext).filter(x => x.punkte > 6 && x.eintrag.titel !== titel)
      setAhnlich(r[0]?.eintrag || null)
    }, 500)
    return () => clearTimeout(t)
  }, [suchtext, eintraege, titel])

  async function waehleDatei(ev) {
    const f = ev.target.files?.[0]
    if (!f) return
    setMeldung(null)
    if (modus === 'Foto') {
      setDatei(await verkleinereFoto(f)); setDateiText('')
    } else {
      const n = f.name.toLowerCase()
      if (n.endsWith('.doc')) return setMeldung({ fehler: true, text: 'Alte .doc-Dateien kann ich nicht lesen. Speicher sie als .docx oder PDF.' })
      if (f.size > 20 * 1024 * 1024) return setMeldung({ fehler: true, text: 'Die Datei ist größer als 20 MB. Magst du nur die wichtigen Seiten als PDF speichern?' })
      setDatei(f)
      setDateiText(await textAusDokument(f).catch(() => ''))
    }
    if (!titel) setTitel(modus === 'Dokument' ? f.name.replace(/\.\w+$/, '') : '')
  }

  const istDateiModus = modus === 'Foto' || modus === 'Dokument'
  const leer = !kernsatz.trim() && !worte.trim()

  async function behalten(ev) {
    ev.preventDefault()
    if (sprache.hoert) sprache.stopp()
    if (istDateiModus && !datei) return setMeldung({ fehler: true, text: `Wähl zuerst ${modus === 'Foto' ? 'ein Foto' : 'ein Dokument'} aus.` })
    if (modus === 'Link' && !host(url)) return setMeldung({ fehler: true, text: 'Der Link sieht nicht ganz richtig aus.' })
    if (!istDateiModus && leer && !titel.trim()) return setMeldung({ fehler: true, text: 'Ein Satz reicht. Alles andere ist optional.' })
    setSpeichert(true); setMeldung(null)
    try {
      const e = await erstelleEintrag({
        titel: titel.trim(), art, autor_oder_quelle: autor.trim(),
        url: modus === 'Link' ? url.trim() : null,
        eigene_worte: worte.trim(), kernsatz: kernsatz.trim(),
        ueberraschung: ueberraschung.trim(), kontext: kontext.trim(),
        status: istDateiModus && leer ? 'unverarbeitet' : 'fertig',
        erfasst_als: modus,
        quellen_status: 'keine',
      }, datei ? [{ typ: modus, file: datei, text: dateiText }] : [])
      ersetze(e)
      anreichern(e)
      // Der Merkliste-Punkt ist damit erledigt und verschwindet leise von der Liste.
      if (merk) {
        if (!e.id.startsWith('lokal-')) await wurdeEintrag(merk.id, e.id).catch(err => console.warn('Merkliste nicht aktualisiert', err))
        setMerk(null)
      }
      setMeldung({ text: e._ausstehend
        ? 'Behalten. Gerade ist keine Verbindung, ich speichere es, sobald du wieder online bist.'
        : istDateiModus && leer ? 'Behalten. Es wartet unter „Unverarbeitet“, bis du einen Satz dazu schreibst.'
        : merk ? 'Behalten und von der Merkliste genommen. Irgendwann taucht es wieder auf.'
        : 'Behalten. Irgendwann taucht es wieder auf.', id: e.id })
      setTitel(''); setArt('Sonstiges'); setAutor(''); setWorte(''); setUrl(''); setKernsatz('')
      setUeberraschung(''); setKontext(''); setDatei(null); setDateiText(''); setVorschlag('')
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      console.error(err)
      setMeldung({ fehler: true, text: 'Speichern hat gerade nicht geklappt. Deine Eingaben sind noch da, versuch es gleich nochmal.' })
    }
    setSpeichert(false)
  }

  const linkHost = useMemo(() => host(url), [url])
  const vorschau = useMemo(() => (datei && datei.type.startsWith('image/') ? URL.createObjectURL(datei) : null), [datei])
  useEffect(() => () => vorschau && URL.revokeObjectURL(vorschau), [vorschau])

  return (
    <form onSubmit={behalten}>
      <h1>Festhalten</h1>
      {meldung && (
        <div className={meldung.fehler ? 'hinweis fehler' : 'hinweis ok'} role={meldung.fehler ? 'alert' : 'status'} style={{ marginBottom: 12 }}>
          {meldung.text}
          {meldung.id && !meldung.id.startsWith('lokal-') && (
            <button type="button" className="leise" style={{ display: 'block' }} onClick={() => gehe(`eintrag/${meldung.id}`)}>Ansehen</button>
          )}
        </div>
      )}
      {merk && (
        <div className="hinweis" style={{ marginBottom: 12 }}>
          Von deiner Merkliste{merk.warum ? <>. Du wolltest es, weil: <span className="serif" style={{ fontStyle: 'italic' }}>{merk.warum}</span></> : '.'}
        </div>
      )}
      <p className="muted">Wie willst du es festhalten?</p>
      <div className="seg" role="group" aria-label="Art der Erfassung">
        {MODI.map(m => (
          <button type="button" key={m} className={m === modus ? 'an' : ''} aria-pressed={m === modus}
            onClick={() => { setModus(m); setDatei(null); setMeldung(null) }}>{m}</button>
        ))}
      </div>

      {modus === 'Sprechen' && (
        spracheMoeglich ? (
          <>
            <button type="button" className={'pri breit' + (sprache.hoert ? ' mic an' : '')}
              style={{ minHeight: 64, fontSize: 18, marginTop: 8, borderRadius: 999, width: '100%', height: 'auto' }}
              onClick={() => sprache.hoert ? sprache.stopp() : sprache.start()}>
              <Icon name={sprache.hoert ? 'stopp' : 'mic'} /> {sprache.hoert ? 'Fertig' : worte ? 'Weiter erzählen' : 'Aufnehmen'}
            </button>
            <p className="muted zentriert" style={{ margin: '8px 0 0' }} aria-live="polite">
              {sprache.fehler || (sprache.hoert ? 'Hört zu …' : vorschlag || 'Erzähl es, wie einer Freundin. Nachklang schreibt mit, kostenlos über die Spracherkennung deines Handys.')}
            </p>
            {!vorschlag && <Fragen />}
            {sprache.zwischen && <p className="muted" style={{ fontStyle: 'italic' }}>{sprache.zwischen}</p>}
            <label htmlFor="worte">Was du erzählt hast, korrigierbar</label>
            <textarea id="worte" value={worte} onChange={e => setWorte(e.target.value)} />
          </>
        ) : (
          <>
            <p className="hinweis">In diesem Browser geht die Spracheingabe hier nicht. Du kannst aber das Mikrofon auf deiner Handy-Tastatur nutzen, um ins Feld zu diktieren, oder einfach schreiben.</p>
            <label htmlFor="worte">Worum ging's, in deinen Worten?</label>
            <textarea id="worte" value={worte} onChange={e => setWorte(e.target.value)} />
            <Anstoesse worte={worte} setWorte={setWorte} feld="worte" />
          </>
        )
      )}

      {modus === 'Link' && (
        <>
          <label htmlFor="url">Link einfügen</label>
          <input id="url" type="url" inputMode="url" placeholder="https://…" value={url} onChange={e => setUrl(e.target.value)} />
          {linkHost && <div className="chip"><span>{art === 'Podcast' ? 'Podcast' : art === 'Film' ? 'Film' : 'Artikel'} auf {linkHost}</span><span className="muted">erkannt</span></div>}
        </>
      )}

      {istDateiModus && (
        <>
          <label className="drop">
            {datei ? (modus === 'Foto' ? 'Anderes Foto wählen' : 'Anderes Dokument wählen') : (modus === 'Foto' ? 'Foto auswählen' : 'Dokument auswählen')}
            <span className="muted">{modus === 'Foto' ? 'z. B. eine Buchseite oder ein Zitat' : 'PDF, Word (.docx) oder Text'}</span>
            <input ref={dateiRef} type="file" hidden onChange={waehleDatei}
              accept={modus === 'Foto' ? 'image/*' : 'application/pdf,.pdf,.docx,.txt,.md,text/plain'} />
          </label>
          {datei && <div className="chip"><span>{modus}: {datei.name}</span><span className="muted">angehängt</span></div>}
          {vorschau && <img className="foto" alt="Ausgewähltes Foto" src={vorschau} />}
        </>
      )}

      <label htmlFor="titel">Was war das?</label>
      <input id="titel" placeholder={modus === 'Link' ? 'Wird sonst erkannt' : 'Buch, Artikel, Film, Podcast …'} value={titel} onChange={e => setTitel(e.target.value)} />
      <ArtWahl art={art} setArt={setArt} />

      {(modus === 'Schreiben' || modus === 'Link' || istDateiModus) && (
        <>
          <label htmlFor="worte2">
            {modus === 'Schreiben' ? 'Worum ging’s, in deinen Worten?' : modus === 'Link' ? 'Ein Satz in deinen Worten'
              : modus === 'Foto' ? 'Warum hast du das fotografiert?' : 'Was nimmst du daraus mit?'}
          </label>
          <textarea id="worte2" value={worte} onChange={e => setWorte(e.target.value)}
            placeholder={modus === 'Schreiben' ? 'So, wie du es einer Freundin erzählen würdest' : ''}
            style={modus === 'Schreiben' ? undefined : { minHeight: 80 }} />
          <Anstoesse worte={worte} setWorte={setWorte} feld="worte2" />
          {modus === 'Link' && <p className="muted" style={{ marginTop: 8 }}>{claude
            ? 'Claude liest den Artikel danach und zeigt dir im Eintrag, was du anders verstanden hast.'
            : 'Der Link wird mit deinen Worten gespeichert. Sobald Claude eingerichtet ist, kann es den Artikel lesen und mit deinen Worten abgleichen.'}</p>}
          {modus === 'Foto' && <p className="muted" style={{ marginTop: 8 }}>Ohne Satz landet das Foto unter „Unverarbeitet“ und kommt nicht in den Rückblick.</p>}
          {modus === 'Dokument' && <p className="muted" style={{ marginTop: 8 }}>{claude
            ? 'Claude liest das Dokument danach und legt dir die Kernaussagen in den Eintrag.'
            : 'Das Dokument wird sicher mitgespeichert. Sobald Claude eingerichtet ist, kann es die Kernaussagen herauslesen.'}</p>}
        </>
      )}

      <label htmlFor="kernsatz">Ein Kernsatz: Was willst du in einem Jahr noch wissen?</label>
      <input id="kernsatz" value={kernsatz} onChange={e => setKernsatz(e.target.value)} />

      <details>
        <summary>Mehr, wenn du magst</summary>
        <label htmlFor="autor" className="opt">Von wem?</label>
        <input id="autor" className="opt" value={autor} onChange={e => setAutor(e.target.value)} placeholder="Autorin, Sender, Website" />
        <label htmlFor="ueb" className="opt">Was hat dich überrascht?</label>
        <textarea id="ueb" className="opt" style={{ minHeight: 60 }} value={ueberraschung} onChange={e => setUeberraschung(e.target.value)} />
        <label htmlFor="kontext" className="opt">Wo, wann, mit wem?</label>
        <input id="kontext" className="opt" placeholder="z. B. Im Zug gelesen" value={kontext} onChange={e => setKontext(e.target.value)} />
      </details>

      <button className="pri breit" style={{ marginTop: 20 }} disabled={speichert}>{speichert ? 'Wird behalten …' : 'Behalten'}</button>

      {ahnlich && (
        <button type="button" className="card breit" style={{ marginTop: 16, display: 'block', textAlign: 'left', border: 0, borderRadius: 18 }}
          onClick={() => gehe(`eintrag/${ahnlich.id}`)}>
          <span className="muted" style={{ display: 'block' }}>Schon mal ähnlich gedacht</span>
          <span className="serif" style={{ fontSize: 18 }}>{ahnlich.titel}{ahnlich.kernsatz ? `: „${ahnlich.kernsatz}“` : ''}</span>
        </button>
      )}
    </form>
  )
}
