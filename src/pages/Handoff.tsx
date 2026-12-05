import { useState } from 'react'
import { Link } from 'react-router-dom'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import ResultPanel from '../components/ResultPanel'
import SectionHead from '../components/SectionHead'

export default function Handoff() {
  const { runs, role, handoffs, peopleVersion } = useWorkspace()
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const run = runs.find(row => row.id === selected) ?? runs[0]
  const signed = handoffs.find(handoff => handoff.runId === run?.id)
  const stale = Boolean(run && !signed && run.peopleVersion !== peopleVersion)
  return <main>
    <SectionHead title={meta.modules[3]} hint="检查输入快照和演算结论，签发并导出交接凭证。" />
    {run ? <div className="work-grid">
      <div className="result-stack">
        <section className="panel"><h2>演算历史</h2><div className="run-list">{runs.map(row => <button key={row.id}
          className="run-choice" aria-pressed={run.id === row.id} onClick={() => { setSelected(row.id); setNote(''); setError('') }}>
          <strong>{row.scenario}</strong><small>{rowTime(row.at)} · {row.inputs.length} 条输入 · 规则 v{row.peopleVersion ?? '—'}</small>
        </button>)}</div></section>
        <section className="panel">
          <div className="actions"><h2>交接凭证</h2><StatusPill tone={signed ? 'good' : stale ? 'warn' : 'neutral'}>{signed ? '已签发' : stale ? '已停签' : '待签发'}</StatusPill></div>
          {signed ? <p className="signed-note">{signed.note}<br /><small>{rowTime(signed.at)}</small></p> :
            <label className="field"><span>交接说明</span><textarea rows={3} disabled={role !== 'reviewer'} value={note} onChange={event => setNote(event.target.value)} /></label>}
          {stale && <p className="feedback" role="alert">认人规则已更新到 v{peopleVersion}，这份待签稿先停签，请回{meta.modules[2]}重算后再签发。</p>}
          <div className="actions action-row">
            {!signed && <Button primary disabled={role !== 'reviewer' || stale} onClick={() => setError(workspace.sign(run.id, note))}>{meta.handoff}</Button>}
            <Button onClick={() => exportHandoff(run, signed)} disabled={!signed || role === 'reader'}>导出凭证</Button>
          </div>
          {error && <p className="feedback" role="alert">{error}</p>}
          {!signed && role !== 'reviewer' && <p>请切换到复核员签发。</p>}
        </section>
      </div>
      <ResultPanel result={run.result} />
    </div> : <section className="empty">暂无结果。<Link className="app-link" to="/workbench">前往{meta.modules[2]}</Link></section>}
  </main>
}
