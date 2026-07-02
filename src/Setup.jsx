import { useState } from 'react'

const PROVIDERS = [
  { value: 'anthropic', label: 'Anthropic (Claude)' },
  { value: 'openai', label: 'OpenAI (GPT)' },
  { value: 'google', label: 'Google (Gemini)' },
]

export default function Setup({ onConfigured }) {
  const [provider, setProvider] = useState('anthropic')
  const [apiKey, setApiKey] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const r = await fetch('/api/configure', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider, apiKey })
    })
    const data = await r.json()
    setLoading(false)
    if (!r.ok) setError(data.error)
    else onConfigured()
  }

  return (
    <div className="setup">
      <h1>Will It AI?</h1>
      <p>Choose your LLM provider and enter your API key to get started. Your key is stored only on this machine and never sent to any server other than your chosen provider.</p>
      <form onSubmit={submit}>
        <label>
          Provider
          <select value={provider} onChange={e => setProvider(e.target.value)}>
            {PROVIDERS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label>
          API Key
          <input
            type="password"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            placeholder="Paste your API key here"
            required
            autoFocus
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit" disabled={loading || !apiKey.trim()}>
          {loading ? 'Saving…' : 'Save & Continue'}
        </button>
      </form>
    </div>
  )
}
