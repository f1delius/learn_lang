import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './db' // open the database (and seed on first run) at startup
import App from './App.tsx'
import { ensurePersistentStorageOnce } from './pwa/storage'

void ensurePersistentStorageOnce()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
