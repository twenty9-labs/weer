import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { Page } from './page'
import './app.css'

const root = document.querySelector('#root')
if (root)
  createRoot(root).render(
    <StrictMode>
      <Page />
    </StrictMode>,
  )

if (import.meta.env.PROD)
  navigator.serviceWorker?.register('/service-worker.js')
