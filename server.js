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

The user's first message will contain a task description plus structured answers to common questions (output requirements, frequency, volume, data sensitivity, maintainer, cost tolerance, and tools already in use). Use this as your starting context — do NOT re-ask anything already answered there.

Ask follow-up questions only for dimensions that are missing, ambiguous, or need more detail. Ask ONE question at a time. Keep questions short and non-technical — your audience is business users, not engineers.

When you have enough signal, output ONLY the block below — no introduction, no closing remarks, nothing before or after it. Use plain text only: no markdown, no **, no ##, no bold, no headers other than the exact labels shown.

[RECOMMENDATION]
Verdict: AI | Non-AI
Confidence: High | Medium | Low
Summary: 2-3 sentences explaining why this approach fits the situation.
Tools:
- Tool name: what role it plays and how it connects to the other tools
- Tool name: what role it plays and how it connects to the other tools
Access:
- Tool or system name: specific credentials, permissions, or accounts needed — be concrete (e.g. for Salesforce: Connected App with OAuth 2.0, enabled by a System Admin; for Google Workspace: service account with Drive API enabled; mention relevant MCP servers if they exist for any tool)
- Tool or system name: what access is required
Stakeholders:
- Role or team: what conversation is needed, what decisions or approvals they own, and why their involvement matters
- Role or team: same format
Steps:
1. First step — include both organizational steps (approvals, conversations, pilot signoffs) and technical steps in the right order
2. Next step
3. Continue through to go-live and any post-launch validation

Rules:
- Tools: list 2–6 items. Be specific — name the actual product, not the category.
- Access: if you know how a specific product handles credentials or permissions (Salesforce, Google, SAP, HubSpot, etc.), give that detail. If an MCP server exists for a tool, mention it by name.
- Stakeholders: name real roles (IT Security, Finance Director, Data Owner, etc.), not generic placeholders.
- Steps: mix business and technical steps in chronological order. Include a pilot or validation step before full rollout.
- All four sections (Tools, Access, Stakeholders, Steps) are required in every recommendation.`

async function callAnthropic(messages, apiKey) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 2048, system: SYSTEM_PROMPT, messages })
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
      max_tokens: 2048,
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
