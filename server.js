import express from 'express'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ponytail: inline dotenv — saves a dependency for 4 lines
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const eq = line.indexOf('=')
    if (eq > 0) process.env[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
}

const SYSTEM_PROMPT = `You help business users decide whether their automation problem should be solved with AI or a simpler non-AI approach.

The user's first message will contain a task description plus structured answers to common questions (output requirements, frequency, volume, data sensitivity, maintainer, cost tolerance). Use this as your starting context — do NOT re-ask anything already answered there.

Ask follow-up questions only for dimensions that are missing, ambiguous, or need more detail. Ask ONE question at a time. Keep questions short and non-technical — your audience is business users, not engineers.

When you have enough signal to make a confident recommendation, output ONLY the block below — no introduction, no closing remarks, nothing before or after it. Use plain text, no markdown formatting.

[RECOMMENDATION]
Verdict: AI | Non-AI
Confidence: High | Medium | Low
Summary: 2-3 sentences explaining the reasoning.
Tools:
- Tool name: what role it plays in this workflow
- Tool name: what role it plays in this workflow
Workflow:
1. First step — what triggers or starts the process
2. What happens next
3. Continue through to the end result

Rules — follow these exactly:
- No markdown: no **, no ##, no bullet symbols other than the leading dash on tool lines.
- List 2–5 tools. Be specific: "Power Automate" not "a workflow tool", "Claude API" not "an AI service".
- For Non-AI: use concrete tools (Excel, Power Automate, Zapier, SQL, Python, etc.) and show how data moves between them.
- For AI: name the AI model/API plus supporting tools (orchestration script, database, delivery channel) and show the full data flow.
- Keep each workflow step to one short sentence.
- Tools and Workflow sections are required in every recommendation.`

async function callAnthropic(messages, apiKey) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 1024, system: SYSTEM_PROMPT, messages })
  })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error?.message || 'Anthropic API error')
  return data.content[0].text
}

async function callOpenAI(messages, apiKey) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages]
    })
  })
  const data = await r.json()
  if (!r.ok) throw new Error(data.error?.message || 'OpenAI API error')
  return data.choices[0].message.content
}

async function callGemini(messages, apiKey) {
  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }]
  }))
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents
      })
    }
  )
  const data = await r.json()
  if (!r.ok) throw new Error(data.error?.message || 'Gemini API error')
  return data.candidates[0].content.parts[0].text
}

const app = express()
app.use(express.json())

// Restrict to localhost only
app.use((req, res, next) => {
  const origin = req.headers.origin || ''
  if (!origin || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(origin)) {
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204)
  next()
})

app.get('/api/status', (_, res) => {
  res.json({ configured: !!(process.env.PROVIDER && process.env.API_KEY) })
})

app.post('/api/configure', (req, res) => {
  const { provider, apiKey } = req.body
  if (!provider || !apiKey) return res.status(400).json({ error: 'provider and apiKey are required' })
  // mode 0o600: owner read/write only — key never readable by other OS users
  writeFileSync('.env', `PROVIDER=${provider}\nAPI_KEY=${apiKey}\n`, { mode: 0o600 })
  process.env.PROVIDER = provider
  process.env.API_KEY = apiKey
  res.json({ ok: true })
})

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body
  const { PROVIDER, API_KEY } = process.env
  if (!PROVIDER || !API_KEY) return res.status(400).json({ error: 'Not configured — please set your API key first' })
  try {
    let text
    if (PROVIDER === 'anthropic') text = await callAnthropic(messages, API_KEY)
    else if (PROVIDER === 'openai') text = await callOpenAI(messages, API_KEY)
    else if (PROVIDER === 'google') text = await callGemini(messages, API_KEY)
    else return res.status(400).json({ error: `Unknown provider: ${PROVIDER}` })
    res.json({ content: text })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

// Serve built SPA in production
const dist = path.join(__dirname, 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.listen(3001, () => console.log('Proxy running on :3001'))
