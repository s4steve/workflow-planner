import { useState, useRef, useEffect } from 'react'
import IntakeForm from './IntakeForm'
import PlanPage from './PlanPage'

const KNOWN_SECTIONS = ['Verdict', 'Confidence', 'Summary', 'Tools', 'Access', 'Stakeholders', 'Steps']

function parseRecommendation(text) {
  if (!text.includes('[RECOMMENDATION]')) return null
  const body = text.split('[RECOMMENDATION]')[1]

  const sections = {}
  let current = null
  let lines = []

  for (const raw of body.split('\n')) {
    const line = raw.trim().replace(/\*\*/g, '').replace(/^#+\s*/, '')
    const header = KNOWN_SECTIONS.find(s => line.startsWith(`${s}:`))
    if (header) {
      if (current) sections[current] = lines
      current = header
      const rest = line.slice(header.length + 1).trim()
      lines = rest ? [rest] : []
    } else if (current && line) {
      lines.push(line.replace(/^[-•*\d.]+\s*/, '').replace(/\*\*/g, ''))
    }
  }
  if (current) sections[current] = lines

  const parseNamed = (s) => {
    const i = s.indexOf(':')
    return i > 0 ? { name: s.slice(0, i).trim(), desc: s.slice(i + 1).trim() } : { name: s, desc: '' }
  }

  return {
    verdict:      sections.Verdict?.[0]              || '',
    confidence:   sections.Confidence?.[0]           || '',
    summary:     (sections.Summary      || []).join(' ') || '',
    tools:       (sections.Tools        || []).filter(Boolean).map(parseNamed),
    access:      (sections.Access       || []).filter(Boolean).map(parseNamed),
    stakeholders:(sections.Stakeholders || []).filter(Boolean).map(parseNamed),
    steps:       (sections.Steps        || []).filter(Boolean),
  }
}

export default function Chat({ onReconfigure }) {
  const [phase, setPhase] = useState('intake') // 'intake' | 'chat' | 'done'
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [recommendation, setRecommendation] = useState(null)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading])

  async function sendToLLM(msgs) {
    setLoading(true)
    setError('')
    const r = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: msgs })
    })
    const data = await r.json()
    setLoading(false)
    if (!r.ok) { setError(data.error); return }

    const rec = parseRecommendation(data.content)
    if (rec) {
      setRecommendation(rec)
      setPhase('done')
    } else {
      setMessages(m => [...m, { role: 'assistant', content: data.content }])
    }
  }

  function handleIntakeSubmit(intakeText) {
    const initial = [{ role: 'user', content: intakeText }]
    setMessages(initial)
    setPhase('chat')
    sendToLLM(initial)
  }

  function handleChatSubmit(e) {
    e.preventDefault()
    if (!input.trim()) return
    const next = [...messages, { role: 'user', content: input.trim() }]
    setMessages(next)
    setInput('')
    sendToLLM(next)
  }

  function restart() {
    setMessages([])
    setRecommendation(null)
    setError('')
    setInput('')
    setPhase('intake')
  }

  if (phase === 'done' && recommendation) {
    return <PlanPage rec={recommendation} onRestart={restart} onReconfigure={onReconfigure} />
  }

  return (
    <div className="chat">
      <header>
        <h1>Will It AI?</h1>
        <button className="link" onClick={onReconfigure}>Change API key</button>
      </header>

      {phase === 'intake' && (
        <div className="intake-wrapper">
          <p className="intake-intro">
            Answer a few quick questions about your task and we'll determine whether AI is the right tool — or whether something simpler will do the job better.
          </p>
          <IntakeForm onSubmit={handleIntakeSubmit} />
        </div>
      )}

      {phase === 'chat' && (
        <>
          <div className="messages">
            {/* skip messages[0] — the raw intake blob sent to the LLM */}
            {messages.slice(1).map((m, i) => (
              <div key={i} className={`message ${m.role}`}>{m.content}</div>
            ))}
            {loading && <div className="message assistant loading"><span /><span /><span /></div>}
            {error && <p className="error">{error}</p>}
            <div ref={bottomRef} />
          </div>

          <form className="input-row" onSubmit={handleChatSubmit}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Type your answer…"
              disabled={loading}
              autoFocus
            />
            <button type="submit" disabled={loading || !input.trim()}>Send</button>
          </form>
        </>
      )}
    </div>
  )
}
