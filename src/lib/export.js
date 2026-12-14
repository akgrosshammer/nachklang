// Vollständiger Export: JSON (alles), Markdown (eine Datei pro Eintrag) und Anhänge, als ZIP.
import { anhangBlob } from './daten'

const datum = iso => new Date(iso).toISOString().slice(0, 10)
const dateiname = s => (s || 'ohne-titel').toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'eintrag'

function markdown(e) {
  const z = [`# ${e.titel || 'Ohne Titel'}`, '']
  const meta = [e.art, e.autor_oder_quelle, datum(e.erstellt_am), e.thema && `Thema: ${e.thema}`].filter(Boolean)
  z.push(meta.join(' · '), '')
  if (e.url) z.push(`Link: ${e.url}`, '')
  if (e.kernsatz) z.push(`> ${e.kernsatz}`, '')
  if (e.eigene_worte) z.push('## Deine Worte', '', e.eigene_worte, '')
  if (e.ueberraschung) z.push('## Was dich überrascht hat', '', e.ueberraschung, '')
  if (e.kontext) z.push('## Wo, wann, mit wem', '', e.kontext, '')
  if (e.quellen_zusammenfassung) {
    z.push('## Was die Quelle sagt', '', e.quellen_zusammenfassung, '')
    for (const p of e.quellen_kernpunkte || []) z.push(`- ${p}`)
    if ((e.quellen_kernpunkte || []).length) z.push('')
  }
  if (e.quellen_abgleich) z.push('## Abgleich', '', e.quellen_abgleich, '')
  if ((e.anhaenge || []).length) z.push('## Anhänge', '', ...e.anhaenge.map(a => `- ${a.typ}: anhaenge/${e.id}/${a.dateiname}`), '')
  return z.join('\n')
}

export async function exportiere(eintraege) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  zip.file('nachklang.json', JSON.stringify({ exportiert_am: new Date().toISOString(), eintraege }, null, 2))
  const md = zip.folder('eintraege')
  const namen = new Set()
  for (const e of eintraege) {
    let n = `${datum(e.erstellt_am)}-${dateiname(e.titel)}`
    while (namen.has(n)) n += '-2'
    namen.add(n)
    md.file(`${n}.md`, markdown(e))
    for (const a of e.anhaenge || []) {
      try {
        const blob = await anhangBlob(a)
        if (blob) zip.file(`anhaenge/${e.id}/${a.dateiname}`, blob)
      } catch { /* einzelner Anhang fehlt: Export läuft trotzdem weiter */ }
    }
  }
  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `nachklang-export-${datum(new Date().toISOString())}.zip`
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
