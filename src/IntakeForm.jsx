import { useState } from 'react'

const FIELDS = [
  {
    id: 'determinism',
    label: 'Output requirements',
    description: 'Does this task need an exact, predictable output every time, or is some variation acceptable?',
    type: 'select',
    options: [
      'Exact / deterministic output required',
      'Mostly consistent — minor variation is OK',
      'Creative or flexible output is fine',
    ],
  },
  {
    id: 'frequency',
    label: 'How often will this run?',
    description: 'Frequency affects whether a lightweight scheduler or a more robust solution makes sense.',
    type: 'select',
    options: [
      'One-time only',
      'On demand (unpredictable)',
      'Daily or weekly',
      'Multiple times per day',
      'Real-time / continuous',
    ],
  },
  {
    id: 'volume',
    label: 'Volume per run',
    description: 'How many items, records, or transactions will this process each time it runs?',
    type: 'select',
    options: [
      'A handful (under 10)',
      'Dozens',
      'Hundreds',
      'Thousands or more',
    ],
  },
  {
    id: 'maintainer',
    label: 'Who will maintain this?',
    description: 'The right solution depends on who will own it long-term.',
    type: 'select',
    options: [
      'Non-technical business user',
      'Someone comfortable with tools like Excel or Zapier',
      'A developer or IT team member',
    ],
  },
  {
    id: 'cost',
    label: 'Cost tolerance',
    description: "Some solutions carry ongoing per-use costs. What's your appetite for that?",
    type: 'select',
    options: [
      'Minimize cost — free or near-free only',
      'Modest ongoing cost is acceptable',
      'Cost is not a primary concern',
    ],
  },
  {
    id: 'sensitivity',
    label: 'Data sensitivity',
    description: 'Select all that apply. Regulated or sensitive data limits which solutions are viable.',
    type: 'checkbox',
    options: [
      'Personal data (PII / GDPR)',
      'Financial records',
      'Health information (HIPAA)',
      'Legal or contractual documents',
      'No sensitive data',
    ],
  },
]

const COMMON_TOOLS = [
  'Microsoft Excel',
  'Google Sheets',
  'Outlook / Exchange',
  'Gmail',
  'Microsoft Teams',
  'Slack',
  'SharePoint',
  'Google Drive',
  'Salesforce',
  'HubSpot',
  'QuickBooks',
  'SAP',
  'Power BI',
  'Tableau',
  'Zapier',
  'Power Automate',
  'SQL / Database',
  'Notion',
  'Airtable',
  'Microsoft Dynamics',
]

const defaults = Object.fromEntries(
  FIELDS.map(f => [f.id, f.type === 'checkbox' ? [] : f.options[0]])
)

function toggle(arr, val) {
  return arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val]
}

export default function IntakeForm({ onSubmit }) {
  const [description, setDescription] = useState('')
  const [values, setValues] = useState(defaults)
  const [selectedTools, setSelectedTools] = useState([])
  const [customTools, setCustomTools] = useState([])
  const [customInput, setCustomInput] = useState('')

  function set(id, val) {
    setValues(v => ({ ...v, [id]: val }))
  }

  function addCustomTool() {
    const name = customInput.trim()
    if (!name || customTools.includes(name) || selectedTools.includes(name)) return
    setCustomTools(t => [...t, name])
    setCustomInput('')
  }

  function handleCustomKeyDown(e) {
    if (e.key === 'Enter') { e.preventDefault(); addCustomTool() }
  }

  function handleSubmit(e) {
    e.preventDefault()
    const lines = FIELDS.map(f => {
      const v = values[f.id]
      const answer = Array.isArray(v) ? (v.length ? v.join(', ') : 'None selected') : v
      return `• ${f.label}: ${answer}`
    })
    const allTools = [...selectedTools, ...customTools]
    lines.push(`• Tools / systems in use: ${allTools.length ? allTools.join(', ') : 'None specified'}`)
    onSubmit(`Task description: ${description}\n\nAdditional context:\n${lines.join('\n')}`)
  }

  const allTools = [...selectedTools, ...customTools]

  return (
    <form className="intake" onSubmit={handleSubmit}>
      <div className="intake-field full">
        <label htmlFor="description">What do you want to automate?</label>
        <p className="field-hint">Describe the task or process in plain language. The more detail, the better.</p>
        <textarea
          id="description"
          value={description}
          onChange={e => setDescription(e.target.value)}
          rows={4}
          placeholder="e.g. Every Monday I manually copy sales figures from our CRM into a spreadsheet and email a summary to my manager…"
          required
          autoFocus
        />
      </div>

      <div className="intake-grid">
        {FIELDS.map(f => (
          <div key={f.id} className={`intake-field ${f.type === 'checkbox' ? 'full' : ''}`}>
            <label>{f.label}</label>
            <p className="field-hint">{f.description}</p>

            {f.type === 'select' && (
              <select value={values[f.id]} onChange={e => set(f.id, e.target.value)}>
                {f.options.map(o => <option key={o}>{o}</option>)}
              </select>
            )}

            {f.type === 'checkbox' && (
              <div className="checkbox-group">
                {f.options.map(o => (
                  <label key={o} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={values[f.id].includes(o)}
                      onChange={() => set(f.id, toggle(values[f.id], o))}
                    />
                    {o}
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Tools & integrations */}
      <div className="intake-field full tools-section">
        <label>Tools &amp; systems you work with</label>
        <p className="field-hint">Select any tools this automation should connect to or work alongside. Add others not listed below.</p>

        <div className="checkbox-group tool-grid">
          {COMMON_TOOLS.map(t => (
            <label key={t} className="checkbox-label">
              <input
                type="checkbox"
                checked={selectedTools.includes(t)}
                onChange={() => setSelectedTools(s => toggle(s, t))}
              />
              {t}
            </label>
          ))}
        </div>

        <div className="custom-tool-row">
          <input
            type="text"
            value={customInput}
            onChange={e => setCustomInput(e.target.value)}
            onKeyDown={handleCustomKeyDown}
            placeholder="Add another tool…"
            maxLength={60}
          />
          <button type="button" className="add-btn" onClick={addCustomTool} disabled={!customInput.trim()}>
            Add
          </button>
        </div>

        {customTools.length > 0 && (
          <div className="custom-tags">
            {customTools.map(t => (
              <span key={t} className="custom-tag">
                {t}
                <button
                  type="button"
                  aria-label={`Remove ${t}`}
                  onClick={() => setCustomTools(c => c.filter(x => x !== t))}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}

        {allTools.length > 0 && (
          <p className="tools-summary">{allTools.length} tool{allTools.length !== 1 ? 's' : ''} selected: {allTools.join(', ')}</p>
        )}
      </div>

      <button type="submit" disabled={!description.trim()}>Analyze →</button>
    </form>
  )
}
