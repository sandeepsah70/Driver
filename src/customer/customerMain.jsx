import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import CustomerApp from './CustomerApp.jsx'
import { installKeyboardUiGuard } from '../lib/keyboardGuard.js'

installKeyboardUiGuard()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <CustomerApp />
  </StrictMode>,
)
