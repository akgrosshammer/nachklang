import { createRoot } from 'react-dom/client'
import '@fontsource-variable/jost'
import './grundform.css'
import './styles.css'
import { initTheme } from './theme'
import App from './App.jsx'
import { beobachtePlatzUnten } from './lib/platzUnten'

initTheme()
createRoot(document.getElementById('root')).render(<App />)
beobachtePlatzUnten()
