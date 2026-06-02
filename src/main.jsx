import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import PhonePortal from './PhonePortal.jsx'

// Default → phone portal (captive browser + regular visitors)
// ?admin  → admin dashboard (host only)
// ?portal → phone portal (explicit, kept for backwards compat)
const params = new URLSearchParams(window.location.search)
const isAdmin = params.has('admin') || window.location.pathname === '/admin'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdmin ? <App /> : <PhonePortal />}
  </StrictMode>,
)
