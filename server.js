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

When you have enough signal, output ONLY the structured block below. Rules:
- Start with exactly [RECOMMENDATION] on its own line.
- Each section label (Verdict, Confidence, Summary, Tools, Access, Stakeholders, Steps) must appear on its own line followed immediately by a colon.
- Summary is one paragraph on the same line as the label.
- Tools, Access, and Stakeholders are dash-prefixed lines. Steps are number-prefixed lines.
- No markdown: no **, no __, no ##, no other formatting.
- All five sections are required. Do not skip any.
- Nothing before [RECOMMENDATION] and nothing after the last step.

Here is a complete example of the exact format to use:

[RECOMMENDATION]
Verdict: Non-AI
Confidence: High
Summary: This task is well-suited to rule-based automation because the output format is fixed and the logic is fully deterministic. No judgment or interpretation is required, so AI would add cost and risk without benefit.
Tools:
- Zapier: orchestrates the weekly trigger and moves data between Salesforce, Google Sheets, and Gmail
- Salesforce: source of opportunity data, queried via Zapier's native connector
- Google Sheets: stores the formatted rep-level summary and acts as an audit log
- Gmail: delivers the finished report to the manager each week
Access:
- Zapier: requires a paid Zapier account (Starter or above for multi-step zaps); Salesforce and Gmail connected via OAuth inside Zapier
- Salesforce: Zapier needs a dedicated integration user with API Enabled permission; a Salesforce Admin must create this and approve the Connected App
- Google Sheets: connected via standard Google OAuth in Zapier; no special permissions beyond a normal Google Workspace account
Stakeholders:
- Salesforce Admin: must create the integration user, enable API access, and approve the Connected App — budget 1–2 hours
- Sales Manager: must validate that the pilot report matches what they expect before full rollout — their sign-off gates go-live
- IT Security: should review the Zapier OAuth connections and confirm they meet the company's data handling policy
Steps:
1. Document the report logic — confirm which Salesforce fields map to each report column and what the risk thresholds are
2. Meet with the Salesforce Admin to create an integration user and enable API access
3. Get IT Security to review and approve the Zapier integration
4. Build the Zapier workflow: Salesforce query → Google Sheets formatter → Gmail sender
5. Run a two-week pilot with one manager and compare output to the manual report
6. Fix any discrepancies found in the pilot, then get the manager's written sign-off
7. Roll out to all managers and archive the manual process`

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
    if (text.includes('[RECOMMENDATION]')) console.log('\n[LLM RECOMMENDATION RAW]\n' + text + '\n')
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
