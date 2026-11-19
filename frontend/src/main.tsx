import './index.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { App } from './App'
import { detectInitialLocale, preloadLocale } from './i18n'

// Load the visitor's language before the first paint, so the page does not flash in English.
void preloadLocale(detectInitialLocale()).finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
