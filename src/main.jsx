import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/newsreader/opsz.css'
import '@fontsource-variable/newsreader/opsz-italic.css'
import './styles.css'
import App from './App.jsx'
import { beobachtePlatzUnten } from './lib/platzUnten'

createRoot(document.getElementById('root')).render(<App />)
beobachtePlatzUnten()
