const TEXT = {
  rueckblick: ['Rückblick', 'Bald: ein Rückblick, sobald sich in deinen Einträgen ein Muster zeigt.'],
}

export default function Bald({ seite }) {
  const [titel, satz] = TEXT[seite]
  return (
    <div style={{ paddingTop: 40 }}>
      <h1 style={{ color: 'var(--soft)' }}>{titel}</h1>
      <p className="serif" style={{ fontSize: 20, lineHeight: 1.45, color: 'var(--soft)' }}>{satz}</p>
    </div>
  )
}
