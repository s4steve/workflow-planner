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
    description: 'Some solutions carry ongoing per-use costs. What\'s your appetite for that?',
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

const defaults = Object.fromEntries(
  FIELDS.map(f => [f.id, f.type === 'checkbox' ? [] : f.options[0]])
)

function toggle(arr, val) {
  return arr.includes(val) ? arr.filter(v => v !== val) : [...arr, val]
}

import { useState } from 'react'

export default function IntakeForm({ onSubmit }) {
  const [description, setDescription] = useState('')
  const [values, setValues] = useState(defaults)

  function set(id, val) {
    setValues(v => ({ ...v, [id]: val }))
  }

  function handleSubmit(e) {
    e.preventDefault()
    const lines = FIELDS.map(f => {
      const v = values[f.id]
      const answer = Array.isArray(v) ? (v.length ? v.join(', ') : 'None selected') : v
      return `• ${f.label}: ${answer}`
    })
    onSubmit(`Task description: ${description}\n\nAdditional context:\n${lines.join('\n')}`)
  }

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

      <button type="submit" disabled={!description.trim()}>Analyze →</button>
    </form>
  )
}
