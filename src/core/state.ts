import { publicationCheck, signingCheck } from '../domain/publication'
import { fields, seedRecords } from '../domain/records'
import { aliasTaken, nextCodename, resolvePerson, seedPeople } from '../domain/people'
import { controls } from '../domain/controls'
import { STATE_KEY, readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { Item, Parameters, Person, Role, State } from './types'

function seedState(): State {
  return { items: structuredClone(seedRecords), runs: [], handoffs: [], role: 'operator', people: structuredClone(seedPeople), peopleVersion: 1 }
}

function normalize(stored: State | undefined): State {
  if (!stored) return seedState()
  return {
    ...stored,
    people: Array.isArray(stored.people) ? stored.people : structuredClone(seedPeople),
    peopleVersion: typeof stored.peopleVersion === 'number' ? stored.peopleVersion : 1,
  }
}

export function createWorkspace() {
  let current: State = normalize(readState())
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      notify()
    }
    return error
  }

  // 事务式更新：先重读浏览器存储，在同一同步片段里改完写回。
  // 两个窗口同时提交时，后写的一定读到先写的结果，签发与代称分配不会撞车。
  function update(mutate: (fresh: State) => State | string): string {
    const outcome = mutate(normalize(readState()))
    if (typeof outcome === 'string') return outcome
    return commit(outcome)
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
      if (event.key && event.key !== STATE_KEY) return
      current = normalize(readState())
      notify()
    })
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return update(fresh => ({ ...fresh, role })) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      return update(fresh => {
        if (!item.id) return { ...fresh, items: [...fresh.items, { ...item, id: crypto.randomUUID() }] }
        return { ...fresh, items: fresh.items.map(existing => existing.id === item.id ? item : existing) }
      })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return update(fresh => ({ ...fresh, items: fresh.items.filter(item => item.id !== id) }))
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const error = validateFields(controls, parameters)
      if (error) return error
      return update(fresh => {
        const items = fresh.items.filter(item => selected.includes(item.id))
        if (!items.length) return '请至少选择一条记录。'
        try {
          const run = createSnapshot(items, parameters, scenario, fresh.people, fresh.peopleVersion)
          return { ...fresh, runs: [run, ...fresh.runs] }
        } catch {
          return '演算未完成，请检查当前输入和参数。'
        }
      })
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      return update(fresh => {
        const run = fresh.runs.find(run => run.id === runId)
        if (!run) return '这份演算记录已经不存在。'
        const blocked = publicationCheck(run) || signingCheck(run, fresh.peopleVersion)
        if (blocked) return blocked
        if (fresh.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
        const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...fresh.handoffs]
        return { ...fresh, handoffs }
      })
    },
    addPerson(aliasText: string, group: string) {
      if (current.role !== 'operator') return '当前身份仅可查看认人规则。'
      const text = aliasText.trim()
      if (!text) return '请填写称呼。'
      return update(fresh => {
        if (aliasTaken(fresh.people, text, group)) return '这个称呼已在册，同卷同称呼不能再分给另一个人。'
        const person: Person = { id: crypto.randomUUID(), codename: nextCodename(fresh.people), aliases: [{ text, group }] }
        return { ...fresh, people: [...fresh.people, person], peopleVersion: fresh.peopleVersion + 1 }
      })
    },
    assignAlias(personId: string, aliasText: string, group: string) {
      if (current.role !== 'operator') return '当前身份仅可查看认人规则。'
      const text = aliasText.trim()
      if (!text) return '请填写称呼。'
      return update(fresh => {
        const person = fresh.people.find(entry => entry.id === personId)
        if (!person) return '这位人物已不在册。'
        if (person.mergedInto) return '该组已归并，请在归并后的代称上维护称呼。'
        if (aliasTaken(fresh.people, text, group)) return '这个称呼已在册，同卷同称呼不能再分给另一个人。'
        const people = fresh.people.map(entry => entry.id === personId ? { ...entry, aliases: [...entry.aliases, { text, group }] } : entry)
        return { ...fresh, people, peopleVersion: fresh.peopleVersion + 1 }
      })
    },
    removeAlias(personId: string, aliasText: string, group: string) {
      if (current.role !== 'operator') return '当前身份仅可查看认人规则。'
      return update(fresh => {
        const person = fresh.people.find(entry => entry.id === personId)
        if (!person) return '这位人物已不在册。'
        if (person.mergedInto) return '该组已归并，称呼留在馆内备查。'
        const people = fresh.people.map(entry => entry.id === personId
          ? { ...entry, aliases: entry.aliases.filter(alias => !(alias.text === aliasText && alias.group === group)) }
          : entry)
        return { ...fresh, people, peopleVersion: fresh.peopleVersion + 1 }
      })
    },
    mergePeople(sourceId: string, targetId: string) {
      if (current.role !== 'operator') return '当前身份仅可查看认人规则。'
      if (sourceId === targetId) return '请选择另一组进行归并。'
      return update(fresh => {
        const source = fresh.people.find(entry => entry.id === sourceId)
        const target = resolvePerson(fresh.people, targetId)
        if (!source || !target) return '归并对象已不在册。'
        if (source.mergedInto) return '该组已归并，无需重复操作。'
        if (target.id === source.id) return '请选择另一组进行归并。'
        const people = fresh.people.map(entry => entry.id === source.id ? { ...entry, mergedInto: target.id } : entry)
        return { ...fresh, people, peopleVersion: fresh.peopleVersion + 1 }
      })
    },
  }
}

export const workspace = createWorkspace()
