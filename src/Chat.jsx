import { useState, useRef, useEffect } from 'react'
import IntakeForm from './IntakeForm'

function parseRecommendation(text) {
  if (!text.includes('[RECOMMENDATION]')) return null
  const get = (label) => {
    const match = text.match(new RegExp(`${label}:\\s*(.+)`))
    return match ? match[1].trim() : ''
  }
  return {
    verdict: get('Verdict'),
    confidence: get('Confidence'),
    summary: get('Summary'),
    approach: get('Suggested approach'),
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

  const isAI = recommendation && !recommendation.verdict.toLowerCase().includes('non')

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

      {phase !== 'intake' && (
        <>
          <div className="messages">
            {/* skip messages[0] — the raw intake blob sent to the LLM */}
            {messages.slice(1).map((m, i) => (
              <div key={i} className={`message ${m.role}`}>{m.content}</div>
            ))}

            {loading && <div className="message assistant loading"><span /><span /><span /></div>}
            {error && <p className="error">{error}</p>}

            {recommendation && (
              <div className={`recommendation ${isAI ? 'ai' : 'non-ai'}`}>
                <div className="verdict">{isAI ? '✓ Use AI' : '✗ Not the right fit for AI'}</div>
                <div className="confidence">Confidence: {recommendation.confidence}</div>
                <p>{recommendation.summary}</p>
                {recommendation.approach && (
                  <p><strong>Suggested approach:</strong> {recommendation.approach}</p>
                )}
                <button onClick={restart}>Start over</button>
              </div>
            )}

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
