import type { Result } from '../core/types'
import { StatusPill } from '../library'
import MetricsStrip from './MetricsStrip'
import PlotPanel from './PlotPanel'

export default function ResultPanel({ result }: { result: Result }) {
  return <div className="result-stack" data-testid="result">
    <section className="panel"><h2>{result.headline}</h2><p>{result.summary}</p><MetricsStrip metrics={result.metrics} /></section>
    <section className="panel"><PlotPanel plot={result.plot} />
      <ul className="findings">{result.findings.map(finding => <li key={finding.id}>
        <div><h3>{finding.title}</h3><p>{finding.detail}</p>
          {finding.mentions && finding.mentions.length > 0 &&
            <ul className="mentions" aria-label="各段称呼指向">
              {finding.mentions.map((mention, index) => <li key={index}>
                <span className="mention-alias">{mention.alias}</span><span aria-hidden="true">→</span>
                <strong>{mention.codename}</strong><small>{mention.start + 1}–{mention.end}</small>
              </li>)}
            </ul>}
        </div><StatusPill tone={finding.tone}>{finding.value}</StatusPill>
      </li>)}</ul>
    </section>
  </div>
}
