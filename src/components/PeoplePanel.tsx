import { useState } from 'react'
import { groupNames } from '../core/records'
import type { Person } from '../core/types'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'

function ScopeSelect({ groups, value, onChange, label }: { groups: string[]; value: string; onChange: (value: string) => void; label: string }) {
  return <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
    <option value="">跨卷通用</option>
    {groups.map(name => <option key={name} value={name}>限「{name}」</option>)}
  </select>
}

function PersonCard({ person, roots, groups, editable, onError }: {
  person: Person
  roots: Person[]
  groups: string[]
  editable: boolean
  onError: (message: string) => void
}) {
  const [text, setText] = useState('')
  const [group, setGroup] = useState('')
  const [target, setTarget] = useState('')
  const others = roots.filter(entry => entry.id !== person.id)
  return <section className="person-card">
    <div className="person-head"><strong>{person.codename}</strong><small>{person.aliases.length} 个称呼</small></div>
    <div className="alias-chips">
      {person.aliases.map(alias => <span className="alias-chip" key={alias.text + '|' + alias.group}>
        {alias.text}<small>{alias.group || '跨卷'}</small>
        {editable && <button type="button" aria-label={`移除称呼 ${alias.text}`}
          onClick={() => onError(workspace.removeAlias(person.id, alias.text, alias.group))}>×</button>}
      </span>)}
    </div>
    {editable && <div className="person-actions">
      <input placeholder="新增称呼" aria-label={`为${person.codename}新增称呼`} value={text} onChange={event => setText(event.target.value)} />
      <ScopeSelect groups={groups} value={group} onChange={setGroup} label="称呼适用范围" />
      <Button onClick={() => { const message = workspace.assignAlias(person.id, text, group); onError(message); if (!message) setText('') }}>加称呼</Button>
      {others.length > 0 && <>
        <select aria-label={`把${person.codename}归并到`} value={target} onChange={event => setTarget(event.target.value)}>
          <option value="">归并到…</option>
          {others.map(entry => <option key={entry.id} value={entry.id}>{entry.codename}</option>)}
        </select>
        <Button disabled={!target} onClick={() => onError(workspace.mergePeople(person.id, target))}>归并</Button>
      </>}
    </div>}
  </section>
}

export default function PeoplePanel() {
  const { items, people, peopleVersion, role } = useWorkspace()
  const editable = role === 'operator'
  const [text, setText] = useState('')
  const [group, setGroup] = useState('')
  const [error, setError] = useState('')
  const groups = groupNames(items)
  const roots = people.filter(person => !person.mergedInto)
  const merged = people.filter(person => person.mergedInto)
  const codenameOf = (id: string) => people.find(person => person.id === id)?.codename ?? '未知'
  return <section className="panel">
    <div className="actions"><h2>认人规则 · 代称册</h2><StatusPill tone="neutral">规则版本 v{peopleVersion}</StatusPill></div>
    <p>同一称呼可限定卷别区分同名异人；未限定的称呼跨卷沿用同一代称。两组归为一人后，新卷统一用归并后的代称，停用代称不再分配。规则每次变更都会停签相关待签稿，重算后再签。</p>
    <div className="people-list">
      {roots.map(person => <PersonCard key={person.id} person={person} roots={roots} groups={groups} editable={editable} onError={setError} />)}
    </div>
    {merged.length > 0 && <ul className="people-merged">
      {merged.map(person => <li key={person.id}>{person.codename} 已归并到 {codenameOf(person.mergedInto ?? '')}，原代称停用留档，{person.aliases.length} 个称呼随并。</li>)}
    </ul>}
    {editable && <div className="person-actions person-new">
      <input placeholder="新人物的第一个称呼" aria-label="新人物的第一个称呼" value={text} onChange={event => setText(event.target.value)} />
      <ScopeSelect groups={groups} value={group} onChange={setGroup} label="新人物称呼适用范围" />
      <Button primary onClick={() => { const message = workspace.addPerson(text, group); setError(message); if (!message) setText('') }}>新增人物</Button>
    </div>}
    {error && <p className="feedback" role="alert">{error}</p>}
  </section>
}
