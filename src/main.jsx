import React from 'react'
import { createRoot } from 'react-dom/client'
import { DeviceProvider } from './device'
import { Store } from './store'
import App from './App'
import './styles.css'

// Google Maps Platform Tier 1 Quota & Auth Error Listener
window.gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'))
}
const origConsoleError = console.error
console.error = (...args) => {
  origConsoleError.apply(console, args)
  const msg = args.map(a => String(a)).join(' ')
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'))
  }
}

// Clear any stale dev-mode service worker that could intercept Vite module scripts
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then(regs => {
    regs.forEach(r => r.unregister())
  }).catch(() => {})
}

createRoot(document.getElementById('root')).render(
  <DeviceProvider>
    <Store>
      <App />
    </Store>
  </DeviceProvider>
)
