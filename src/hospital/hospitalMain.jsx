import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import HospitalApp from './HospitalApp.jsx'
import { installKeyboardUiGuard } from '../lib/keyboardGuard.js'

installKeyboardUiGuard()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HospitalApp />
  </StrictMode>,
)
