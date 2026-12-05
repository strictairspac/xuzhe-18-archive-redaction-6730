import type { Mention, Person } from '../core/types'

const stems = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸']

export const seedPeople: Person[] = [
  { id: 'P01', codename: '口述者甲', aliases: [{ text: '周师傅', group: '募集联络卷' }, { text: '老周', group: '' }] },
  { id: 'P02', codename: '口述者乙', aliases: [{ text: '周师傅', group: '社区口述卷' }] },
  { id: 'P03', codename: '口述者丙', aliases: [{ text: '周阿婆', group: '' }] },
]

// 代称只增不减：已归并人物的代称留在册中，不再分给另一个人。
export function nextCodename(people: Person[]): string {
  const used = new Set(people.map(person => person.codename))
  for (let index = 0; ; index += 1) {
    const cycle = Math.floor(index / stems.length)
    const candidate = '口述者' + stems[index % stems.length] + (cycle ? String(cycle + 1) : '')
    if (!used.has(candidate)) return candidate
  }
}

// 沿归并链找到当前生效的人物，新卷统一使用其代称。
export function resolvePerson(people: Person[], id: string): Person | undefined {
  let current = people.find(entry => entry.id === id)
  const seen = new Set<string>([id])
  while (current?.mergedInto && !seen.has(current.mergedInto)) {
    seen.add(current.mergedInto)
    const next = people.find(entry => entry.id === current!.mergedInto)
    if (!next) break
    current = next
  }
  return current
}

// 同一称呼（同卷别或同跨卷）只认一个人，已归并人物名下的称呼也不再分配。
export function aliasTaken(people: Person[], text: string, group: string): boolean {
  return people.some(person => person.aliases.some(alias => alias.text === text && alias.group === group))
}

// 按码点在原文中定位称呼。同一称呼限定卷别的规则优先于跨卷通用规则；
// 同名异人靠卷别区分，跨卷通用称呼在各卷沿用同一代称。
export function findMentions(text: string, group: string, people: Person[]): Mention[] {
  const letters = [...text]
  const rules = new Map<string, { codename: string; units: string[] }>()
  const entries = people.flatMap(person => {
    const root = resolvePerson(people, person.id)
    return root ? person.aliases.map(alias => ({ alias, codename: root.codename })) : []
  })
  for (const pass of ['scoped', 'general'] as const) {
    for (const { alias, codename } of entries) {
      const scoped = alias.group !== ''
      if ((pass === 'scoped') !== scoped) continue
      if (scoped && alias.group !== group) continue
      if (!rules.has(alias.text)) rules.set(alias.text, { codename, units: [...alias.text] })
    }
  }
  const occurrences: Mention[] = []
  for (const [alias, rule] of rules) {
    const size = rule.units.length
    for (let index = 0; index + size <= letters.length; index += 1) {
      if (rule.units.every((unit, offset) => letters[index + offset] === unit)) {
        occurrences.push({ alias, codename: rule.codename, start: index, end: index + size })
      }
    }
  }
  occurrences.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start))
  const mentions: Mention[] = []
  let cursor = -1
  for (const hit of occurrences) {
    if (hit.start < cursor) continue
    mentions.push(hit)
    cursor = hit.end
  }
  return mentions
}
