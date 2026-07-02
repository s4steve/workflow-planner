import { useState, useEffect } from 'react'
import Setup from './Setup'
import Chat from './Chat'

export default function App() {
  const [configured, setConfigured] = useState(null)

  useEffect(() => {
    fetch('/api/status').then(r => r.json()).then(d => setConfigured(d.configured))
  }, [])

  if (configured === null) return null

  return configured
    ? <Chat onReconfigure={() => setConfigured(false)} />
    : <Setup onConfigured={() => setConfigured(true)} />
}
