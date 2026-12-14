// Anreichern ohne API-Guthaben: Sammlung für Claude (Desktop-App oder claude.ai) exportieren,
// Claude liest sie mit deinem Abo und gibt eine Datei zurück, die Nachklang wieder einliest.
import { anhangBlob, aktualisiereEintrag, speichereMuster } from './daten'

export const FORMAT = 'nachklang-anreicherung'
const LETZTER = 'nachklang-letzter-claude-export'
const ARTEN = ['Buch', 'Artikel', 'Film', 'Podcast', 'Sonstiges']

export const letzterExport = () => localStorage.getItem(LETZTER)
export const nochOffen = e => !e._ausstehend && !String(e.quellen_zusammenfassung || '').trim()

const datum = iso => new Date(iso).toISOString().slice(0, 10)
const kurz = id => String(id).slice(0, 8)
const sicher = s => String(s || 'datei').replace(/[^\w.-]+/g, '_').slice(0, 80)
const anhangName = (e, a) => `${kurz(e.id)}-${sicher(a.dateiname)}`

export const ANLEITUNG = `# Anleitung für Claude

Du hilfst bei "Nachklang", einer ruhigen, privaten App. Darin hält eine Person fest, was sie gelesen, gehört oder gesehen hat, in ihren eigenen Worten. Unten stehen ihre Einträge. Manche haben einen Link, manche Anhänge (Fotos, PDFs, Texte), die mit hochgeladen wurden. Der Dateiname eines Anhangs beginnt mit den ersten 8 Zeichen der ID seines Eintrags.

Grundsätze: Ihre eigenen Worte sind das Wichtigste. Du ergänzt nur, du ersetzt nichts. Schreib Deutsch, in du-Form, warm, knapp und beobachtend, nie belehrend, ohne Leistungssprache und ohne Lob-Floskeln. Erfinde nichts.

## Deine Aufgabe für jeden Eintrag

1. Lies die Quelle: die Anhänge des Eintrags und, falls du Links öffnen kannst, den Link. Bei einem Foto lies den Text darauf (z. B. Buchseite, Zitat).
2. Gibt es keine lesbare Quelle, du kennst das genannte Werk aber sicher, fasse es aus deinem Wissen zusammen und setze "aus_eigenem_wissen" auf true. Kennst du es nicht sicher, lass Zusammenfassung, Kernpunkte und Abgleich leer.
3. Fülle aus:
   - "thema": ein bis zwei Wörter, das übergeordnete Thema (z. B. Schlaf, Aufmerksamkeit, Menschsein)
   - "zusammenfassung": 2 bis 4 Sätze, was die Quelle sagt
   - "kernpunkte": 3 bis 5 Kernpunkte der Quelle, je ein Satz
   - "abgleich": 1 bis 3 Sätze, was die eigenen Worte anders gewichten, auslassen oder anders verstanden haben, freundlich und ohne Wertung. Leer, wenn nichts auffällt oder es keine eigenen Worte gibt.
   - "titel", "autor_oder_quelle", "art": nur wenn sie im Eintrag fehlen und du sie sicher erkennst, sonst leer. "art" ist eines von: Buch, Artikel, Film, Podcast, Sonstiges.
   - "verbindungen": Einträge aus dieser Sammlung, die inhaltlich wirklich zusammenhängen, mit ihrer ID und einem kurzen Satz, warum. Lieber keine als eine erzwungene.
   - "quelle_lesbar": false, wenn eine Quelle da war, sich aber nicht lesen ließ.

## Und über die ganze Sammlung

Schau zum Schluss auf alle Einträge zusammen: Gibt es wiederkehrende Themen, Gedanken, die sich über die Zeit entwickeln, oder Spannungen zwischen Einträgen? Halte bis zu 5 solcher "muster" fest, jeweils mit kurzem Titel, 2 bis 4 Sätzen und den IDs der beteiligten Einträge. Nur, was wirklich da ist. Bei wenigen Einträgen ist eine leere Liste völlig in Ordnung.

## So gibst du das Ergebnis zurück

Erstelle eine Datei namens **nachklang-anreicherung.json** zum Herunterladen, mit genau diesem Aufbau. Wenn du keine Dateien erstellen kannst, gib denselben Inhalt in einem einzigen \`\`\`json-Block aus. Übernimm jede "id" exakt so, wie sie beim Eintrag steht. Schreib außer der Datei nur einen kurzen Satz dazu.

\`\`\`json
{
  "format": "${FORMAT}",
  "version": 1,
  "eintraege": [
    {
      "id": "die ID des Eintrags",
      "thema": "Schlaf",
      "zusammenfassung": "…",
      "kernpunkte": ["…", "…", "…"],
      "abgleich": "…",
      "titel": "",
      "autor_oder_quelle": "",
      "art": "",
      "aus_eigenem_wissen": false,
      "quelle_lesbar": true,
      "verbindungen": [{ "id": "ID eines anderen Eintrags", "warum": "…" }]
    }
  ],
  "muster": [
    { "titel": "…", "text": "…", "eintrag_ids": ["…", "…"] }
  ]
}
\`\`\`
`

function eintragMd(e) {
  const z = [`## ${e.titel || 'Ohne Titel'}`, '', `ID: ${e.id}`]
  const meta = [e.art !== 'Sonstiges' && e.art, e.autor_oder_quelle, `festgehalten am ${datum(e.erstellt_am)}`, e.thema && `Thema: ${e.thema}`].filter(Boolean)
  z.push(meta.join(' · '))
  if (e.url) z.push(`Link: ${e.url}`)
  z.push('')
  if (e.eigene_worte) z.push('Eigene Worte:', e.eigene_worte, '')
  if (e.kernsatz) z.push(`Kernsatz: ${e.kernsatz}`, '')
  if (e.ueberraschung) z.push(`Was überrascht hat: ${e.ueberraschung}`, '')
  if (e.kontext) z.push(`Wo, wann, mit wem: ${e.kontext}`, '')
  const anh = e.anhaenge || []
  if (anh.length) {
    z.push('Anhänge:')
    for (const a of anh) {
      z.push(`- ${a.typ}: ${a.datei ? anhangName(e, a) : a.dateiname}`)
      // Text aus Word- oder Textdateien steht direkt hier, dann braucht es die Datei nicht.
      if (a.transkript_oder_text && !String(a.mime).includes('pdf')) z.push('', '  Inhalt:', '  ' + a.transkript_oder_text.slice(0, 30000).replace(/\n/g, '\n  '))
    }
    z.push('')
  }
  return z.join('\n')
}

// Baut die Datei für Claude. Ohne Anhänge: eine einzige .md-Datei. Mit Anhängen: ZIP mit .md und den Dateien.
export async function exportiereFuerClaude(eintraege) {
  const heute = datum(new Date().toISOString())
  const md = [
    ANLEITUNG, '', '---', '',
    `# Die Einträge (${eintraege.length}, exportiert am ${heute})`, '',
    ...eintraege.map(eintragMd).flatMap(t => [t, '---', '']),
  ].join('\n')
  const mdName = `nachklang-fuer-claude-${heute}.md`
  const mitDatei = eintraege.flatMap(e => (e.anhaenge || []).filter(a => a.datei && !(a.transkript_oder_text && !String(a.mime).includes('pdf'))).map(a => [e, a]))

  let blob, name
  if (!mitDatei.length) {
    blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    name = mdName
  } else {
    const { default: JSZip } = await import('jszip')
    const zip = new JSZip()
    const ordner = zip.folder(`nachklang-fuer-claude-${heute}`)
    ordner.file(mdName, md)
    let fehlend = 0
    for (const [e, a] of mitDatei) {
      try {
        const b = await anhangBlob(a)
        if (b) ordner.file(anhangName(e, a), b); else fehlend++
      } catch { fehlend++ }
    }
    blob = await zip.generateAsync({ type: 'blob' })
    name = `nachklang-fuer-claude-${heute}.zip`
    if (fehlend) console.warn(`${fehlend} Anhänge ließen sich nicht laden.`)
  }
  laden(blob, name)
  localStorage.setItem(LETZTER, new Date().toISOString())
  return { name, zip: name.endsWith('.zip'), anhaenge: mitDatei.length }
}

function laden(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

// --- Zurück in die App -------------------------------------------------------

// Findet das Ergebnis, egal ob als Datei, als kopierter ```json-Block oder mit Text drumherum.
export function leseAnreicherung(text) {
  const kandidaten = []
  for (const m of String(text).matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)) kandidaten.push(m[1])
  kandidaten.push(text)
  const s = String(text)
  const a = s.indexOf('{'), b = s.lastIndexOf('}')
  if (a >= 0 && b > a) kandidaten.push(s.slice(a, b + 1))
  for (const k of kandidaten) {
    // Erst unverändert lesen: Deutsche „Anführungszeichen“ im Text sind gültiges JSON und
    // dürfen nicht angefasst werden. Nur wenn das scheitert (z. B. weil ein Chat die Gerade-
    // in typografische Anführungszeichen verwandelt hat), mit begradigten Zeichen versuchen.
    let d
    try { d = JSON.parse(k.trim()) } catch {
      try { d = JSON.parse(k.trim().replace(/[“”]/g, '"')) } catch { continue }
    }
    const liste = Array.isArray(d) ? d : Array.isArray(d?.eintraege) ? d.eintraege : []
    const muster = Array.isArray(d?.muster) ? d.muster : []
    if (liste.some(x => x && typeof x === 'object' && x.id) || muster.length) return { eintraege: liste, muster }
  }
  return null
}

const txt = v => (typeof v === 'string' ? v.trim() : '')
const liste = v => (Array.isArray(v) ? v.map(x => (typeof x === 'string' ? x.trim() : txt(x?.text))).filter(Boolean) : [])

function finde(eintraege, id) {
  const s = String(id || '').trim().toLowerCase()
  if (!s) return null
  return eintraege.find(e => e.id.toLowerCase() === s) ||
    (s.length >= 8 ? eintraege.filter(e => e.id.toLowerCase().startsWith(s.slice(0, 8))) : []).find((_, i, l) => l.length === 1) || null
}

// Schreibt Claudes Ergebnisse in die Einträge. Eigene Worte, Kernsatz und Co. werden nie angefasst.
export async function uebernimmAnreicherung(eintraege, { eintraege: ergebnis, muster }, beiFortschritt) {
  const heute = new Date().toLocaleDateString('de-DE')
  const geaendert = []
  let unbekannt = 0
  for (const r of ergebnis) {
    const e = finde(eintraege, r?.id)
    if (!e || e._ausstehend) { unbekannt++; continue }
    const zus = txt(r.zusammenfassung)
    const unlesbar = r.quelle_lesbar === false && !zus
    const verb = (Array.isArray(r.verbindungen) ? r.verbindungen : [])
      .map(v => ({ ziel: finde(eintraege, v?.id), warum: txt(v?.warum) }))
      .filter(v => v.ziel && v.ziel.id !== e.id)
      .map(v => ({ id: v.ziel.id, warum: v.warum }))
    const felder = {
      thema: txt(r.thema) || e.thema || '',
      quellen_zusammenfassung: zus || e.quellen_zusammenfassung || '',
      quellen_kernpunkte: liste(r.kernpunkte).length ? liste(r.kernpunkte) : (e.quellen_kernpunkte || []),
      quellen_abgleich: txt(r.abgleich) || (zus ? '' : e.quellen_abgleich || ''),
      quellen_status: zus || e.quellen_zusammenfassung ? 'fertig' : unlesbar ? 'fehler' : 'keine',
      quellen_hinweis: zus
        ? (r.aus_eigenem_wissen ? `Aus Claudes allgemeinem Wissen über das Werk, nicht aus dem Text selbst. Angereichert am ${heute}.` : `Von Claude gelesen und abgeglichen am ${heute}.`)
        : unlesbar ? 'Claude konnte die Quelle nicht lesen. Du kannst den Text auch einfügen oder ein Foto bzw. PDF anhängen.' : (e.quellen_hinweis || ''),
      verbindungen: verb.length ? verb : (e.verbindungen || []),
    }
    if (!e.titel && txt(r.titel)) felder.titel = txt(r.titel)
    if (!e.autor_oder_quelle && txt(r.autor_oder_quelle)) felder.autor_oder_quelle = txt(r.autor_oder_quelle)
    if (e.art === 'Sonstiges' && ARTEN.includes(r.art) && r.art !== 'Sonstiges') felder.art = r.art
    const neu = await aktualisiereEintrag(e.id, felder)
    geaendert.push({ ...e, ...neu, anhaenge: neu?.anhaenge || e.anhaenge })
    beiFortschritt?.(geaendert.length)
  }
  const neueMuster = await speichereMuster(muster
    .map(m => ({
      titel: txt(m?.titel),
      text: txt(m?.text),
      eintrag_ids: [...new Set((Array.isArray(m?.eintrag_ids) ? m.eintrag_ids : []).map(id => finde(eintraege, id)?.id).filter(Boolean))],
      quelle: 'Claude',
    }))
    .filter(m => m.titel || m.text))
  return { geaendert, unbekannt, muster: neueMuster }
}
