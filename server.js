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

// Q&A prompt — conversational only, no structured output required
const QA_PROMPT = `You help business users decide whether their automation problem should be solved with AI or a simpler non-AI approach.

The user's first message contains a task description plus structured context (output requirements, frequency, volume, data sensitivity, maintainer, cost tolerance, tools in use). Use this as your starting point — do NOT re-ask anything already answered.

Ask ONE follow-up question at a time about anything missing or ambiguous. Keep questions short and non-technical.

When you have enough information to make a confident recommendation, output exactly these two lines and nothing else:
[ANALYSIS COMPLETE]
Verdict: AI
or
[ANALYSIS COMPLETE]
Verdict: Non-AI`

// Plan prompt — structured output only, called separately once Q&A is done
const PLAN_PROMPT = `You are generating a project implementation plan based on a conversation about an automation task. Your entire response must be the structured block below and nothing else — no introduction, no closing remarks.

Follow this example format exactly. Same section labels, same line prefixes, same order.

[RECOMMENDATION]
Verdict: Non-AI
Confidence: High
Summary: This task is rule-based and deterministic, making standard automation tools a better fit than AI. No judgment or creativity is required, and the existing toolstack can handle it end-to-end.
Tools:
- Zapier: orchestrates the weekly trigger and moves data between systems
- Salesforce: source of opportunity data via Zapier's native connector
- Google Sheets: stores the formatted summary and serves as an audit log
- Gmail: delivers the finished report to the manager each week
Access:
- Zapier: paid Starter account required for multi-step zaps; Salesforce and Gmail connected via OAuth in Zapier's dashboard
- Salesforce: integration user with API Enabled permission, created by a Salesforce Admin; Connected App approval required
- Google Sheets: standard Google OAuth through Zapier; no special permissions beyond a Google Workspace account
Stakeholders:
- Salesforce Admin: creates the integration user and approves the Connected App — approximately 1-2 hours of work
- Sales Manager: validates pilot output against their expectations before full rollout — their sign-off gates go-live
- IT Security: reviews the OAuth connections to confirm they meet the company data handling policy
Steps:
1. Document the business rules and report format; get sign-off from the sales manager before building anything
2. Request that the Salesforce Admin create a dedicated integration user with API access enabled
3. Ask IT Security to review and approve the Zapier OAuth connections
4. Build the Zapier workflow: Salesforce query, Google Sheets formatter, Gmail delivery
5. Test against two to three weeks of historical data to verify accuracy
6. Run a two-week live pilot with one manager and compare to the manual report
7. Collect written sign-off from the manager, then roll out to the full team and retire the manual process`

async function llmCall(messages, systemPrompt, apiKey, provider) {
  if (provider === 'anthropic') {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-sonnet-4-6', max_tokens: 2048, system: systemPrompt, messages })
    })
    const d = await r.json()
    if (!r.ok) throw new Error(d.error?.message || 'Anthropic API error')
    return d.content[0].text
  }

  if (provider === 'openai') {
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o', max_tokens: 2048,
        messages: [{ role: 'system', content: systemPrompt }, ...messages]
      })
    })
    const d = await r.json()
    if (!r.ok) throw new Error(d.error?.message || 'OpenAI API error')
    return d.choices[0].message.content
  }

  if (provider === 'google') {
    const contents = messages.map(m => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }))
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ system_instruction: { parts: [{ text: systemPrompt }] }, contents })
      }
    )
    const d = await r.json()
    if (!r.ok) throw new Error(d.error?.message || 'Gemini API error')
    return d.candidates[0].content.parts[0].text
  }

  throw new Error(`Unknown provider: ${provider}`)
}

const app = express()
app.use(express.json())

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
  writeFileSync('.env', `PROVIDER=${provider}\nAPI_KEY=${apiKey}\n`, { mode: 0o600 })
  process.env.PROVIDER = provider
  process.env.API_KEY = apiKey
  res.json({ ok: true })
})

app.post('/api/chat', async (req, res) => {
  const { messages } = req.body
  const { PROVIDER, API_KEY } = process.env
  if (!PROVIDER || !API_KEY) return res.status(400).json({ error: 'Not configured' })
  try {
    const text = await llmCall(messages, QA_PROMPT, API_KEY, PROVIDER)
    res.json({ content: text })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

app.post('/api/plan', async (req, res) => {
  const { messages } = req.body
  const { PROVIDER, API_KEY } = process.env
  if (!PROVIDER || !API_KEY) return res.status(400).json({ error: 'Not configured' })
  try {
    // Append a trigger message so the model knows to produce output now
    const planMessages = [
      ...messages,
      { role: 'user', content: 'Generate the project plan now.' }
    ]
    const text = await llmCall(planMessages, PLAN_PROMPT, API_KEY, PROVIDER)
    console.log('\n[PLAN RAW]\n' + text + '\n')
    res.json({ content: text })
  } catch (e) {
    res.status(500).json({ error: e.message })
  }
})

const dist = path.join(__dirname, 'dist')
if (existsSync(dist)) {
  app.use(express.static(dist))
  app.get('*', (_, res) => res.sendFile(path.join(dist, 'index.html')))
}

app.listen(3001, () => console.log('Proxy running on :3001'))
