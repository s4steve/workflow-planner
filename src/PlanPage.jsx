function Section({ title, icon, children }) {
  return (
    <div className="plan-card">
      <h2 className="plan-card-title"><span className="plan-icon">{icon}</span>{title}</h2>
      {children}
    </div>
  )
}

function NamedList({ items }) {
  return (
    <ul className="named-list">
      {items.map((item, i) => (
        <li key={i}>
          {item.name && <span className="named-list-name">{item.name}</span>}
          {item.desc && <span className="named-list-desc">{item.name ? ` — ${item.desc}` : item.desc}</span>}
        </li>
      ))}
    </ul>
  )
}

export default function PlanPage({ rec, onRestart, onReconfigure }) {
  const isAI = !rec.verdict.toLowerCase().includes('non')

  return (
    <div className="plan-page">
      <header className="plan-header">
        <h1>Will It AI?</h1>
        <div className="plan-header-actions">
          <button className="link" onClick={onReconfigure}>Change API key</button>
          <button onClick={onRestart}>Start over</button>
        </div>
      </header>

      <div className="plan-body">

        {/* Hero */}
        <div className={`plan-hero ${isAI ? 'ai' : 'non-ai'}`}>
          <div className="plan-hero-top">
            <span className="plan-verdict">{isAI ? '✓ Use AI' : '✗ Non-AI approach recommended'}</span>
            <span className={`plan-confidence confidence-${rec.confidence.toLowerCase()}`}>
              {rec.confidence} confidence
            </span>
          </div>
          <p className="plan-summary">{rec.summary}</p>
        </div>

        {/* Tools + Access side by side */}
        <div className="plan-grid-2">
          {rec.tools.length > 0 && (
            <Section title="Tools Required" icon="🔧">
              <NamedList items={rec.tools} />
            </Section>
          )}

          {rec.access.length > 0 && (
            <Section title="Access &amp; Credentials" icon="🔑">
              <NamedList items={rec.access} />
            </Section>
          )}
        </div>

        {/* Stakeholder conversations */}
        {rec.stakeholders.length > 0 && (
          <Section title="Stakeholder Conversations" icon="💬">
            <p className="plan-card-hint">These conversations should happen before or alongside the technical work.</p>
            <NamedList items={rec.stakeholders} />
          </Section>
        )}

        {/* Implementation steps */}
        {rec.steps.length > 0 && (
          <Section title="Implementation Steps" icon="📋">
            <p className="plan-card-hint">Steps are ordered to account for approvals and dependencies. Complete each before moving on.</p>
            <ol className="plan-steps">
              {rec.steps.map((step, i) => (
                <li key={i}>
                  <div className="step-marker">{i + 1}</div>
                  <div className="step-content">{step}</div>
                </li>
              ))}
            </ol>
          </Section>
        )}

        <div className="plan-footer">
          <button onClick={onRestart}>Start a new analysis</button>
        </div>
      </div>
    </div>
  )
}
