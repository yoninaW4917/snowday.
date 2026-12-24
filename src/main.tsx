import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/sniglet/latin-400.css'
import '@fontsource/sniglet/latin-800.css'
import '@fontsource/ibarra-real-nova/latin-500.css'
import '@fontsource/ibarra-real-nova/latin-600.css'
import '@fontsource/ibarra-real-nova/latin-500-italic.css'
import '@fontsource/ibarra-real-nova/latin-600-italic.css'
import './styles/index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
