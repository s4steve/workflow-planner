import { useState, useRef, useEffect } from 'react'
import IntakeForm from './IntakeForm'
import PlanPage from './PlanPage'

const KNOWN_SECTIONS = ['Verdict', 'Confidence', 'Summary', 'Tools', 'Access', 'Stakeholders', 'Steps']

function parsePlan(text) {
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
    verdict:      sections.Verdict?.[0]               || '',
    confidence:   sections.Confidence?.[0]            || '',
    summary:     (sections.Summary      || []).join(' ') || '',
    tools:       (sections.Tools        || []).filter(Boolean).map(parseNamed),
    access:      (sections.Access       || []).filter(Boolean).map(parseNamed),
    stakeholders:(sections.Stakeholders || []).filter(Boolean).map(parseNamed),
    steps:       (sections.Steps        || []).filter(Boolean),
  }
}

function parseAnalysisComplete(text) {
  if (!text.includes('[ANALYSIS COMPLETE]')) return null
  const verdict = text.match(/Verdict:\s*(AI|Non-AI)/i)
  return verdict ? verdict[1] : 'AI'
}

export default function Chat({ onReconfigure }) {
  const [phase, setPhase] = useState('intake') // 'intake' | 'chat' | 'planning' | 'done'
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [plan, setPlan] = useState(null)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, loading])

  async function generatePlan(msgs) {
    setPhase('planning')
    setError('')
    const r = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: msgs })
    })
    const data = await r.json()
    if (!r.ok) { setError(data.error); setPhase('chat'); return }
    const parsed = parsePlan(data.content)
    if (parsed) {
      setPlan(parsed)
      setPhase('done')
    } else {
      setError('Could not parse the project plan. Please try again.')
      setPhase('chat')
    }
  }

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

    const verdict = parseAnalysisComplete(data.content)
    if (verdict !== null) {
      // Q&A is done — kick off the plan generation call automatically
      generatePlan(msgs)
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
    setPlan(null)
    setError('')
    setInput('')
    setPhase('intake')
  }

  if (phase === 'done' && plan) {
    return <PlanPage rec={plan} onRestart={restart} onReconfigure={onReconfigure} />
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

      {(phase === 'chat' || phase === 'planning') && (
        <>
          <div className="messages">
            {/* skip messages[0] — the raw intake blob */}
            {messages.slice(1).map((m, i) => (
              <div key={i} className={`message ${m.role}`}>{m.content}</div>
            ))}

            {loading && <div className="message assistant loading"><span /><span /><span /></div>}

            {phase === 'planning' && (
              <div className="message assistant planning-msg">
                Building your project plan…
                <span className="planning-dots"><span /><span /><span /></span>
              </div>
            )}

            {error && <p className="error">{error}</p>}
            <div ref={bottomRef} />
          </div>

          {phase === 'chat' && (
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
          )}
        </>
      )}
    </div>
  )
}
