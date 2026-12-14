// Spracheingabe über die Web Speech API (in Chrome auf Android und am Desktop kostenlos).
import { useEffect, useRef, useState } from 'react'

const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export const spracheMoeglich = Boolean(SR)

export function useSprache(onText) {
  const [hoert, setHoert] = useState(false)
  const [zwischen, setZwischen] = useState('')
  const [fehler, setFehler] = useState('')
  const rec = useRef(null)
  const soll = useRef(false)
  const cb = useRef(onText)
  cb.current = onText

  useEffect(() => () => { soll.current = false; rec.current?.abort() }, [])

  function start() {
    if (!SR) return
    setFehler('')
    const r = new SR()
    r.lang = 'de-DE'
    r.continuous = true
    r.interimResults = true
    r.onresult = ev => {
      let z = ''
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i]
        if (res.isFinal) cb.current(res[0].transcript.trim())
        else z += res[0].transcript
      }
      setZwischen(z)
    }
    r.onerror = ev => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        soll.current = false
        setFehler('Das Mikrofon ist nicht freigegeben. Du kannst es in den Browser-Einstellungen erlauben oder einfach schreiben.')
      } else if (ev.error === 'network') {
        soll.current = false
        setFehler('Für die Spracherkennung braucht es gerade Internet.')
      }
    }
    // Android beendet die Erkennung nach Pausen von selbst: dann still neu starten.
    r.onend = () => {
      setZwischen('')
      if (soll.current) { try { r.start() } catch { soll.current = false; setHoert(false) } }
      else setHoert(false)
    }
    rec.current = r
    soll.current = true
    setHoert(true)
    try { r.start() } catch { /* läuft schon */ }
  }

  function stopp() {
    soll.current = false
    rec.current?.stop()
  }

  return { hoert, zwischen, fehler, start, stopp }
}
