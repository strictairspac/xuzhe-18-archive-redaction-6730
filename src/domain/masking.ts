import type { Mention } from '../core/types'

type Hit = {start: number; end: number; labels: string[]}
export type Rule = {label: string; pattern: RegExp}

// 预览按原文逐段拼接：命中码点换成等长实心条，称呼换成对应代称。
// 与实心条重叠的称呼以遮盖为准，不出现在公开文本里。
export function composePreview(text: string, spans: Hit[], mentions: Mention[]) {
  const letters = [...text]
  const events = [
    ...spans.map(span => ({start: span.start, end: span.end, replacement: '■'.repeat(span.end - span.start)})),
    ...mentions
      .filter(mention => !spans.some(span => mention.start < span.end && span.start < mention.end))
      .map(mention => ({start: mention.start, end: mention.end, replacement: `〔${mention.codename}〕`})),
  ].sort((a, b) => a.start - b.start)
  const parts: string[] = []
  let cursor = 0
  for (const event of events) {
    parts.push(letters.slice(cursor, event.start).join(''), event.replacement)
    cursor = event.end
  }
  parts.push(letters.slice(cursor).join(''))
  return parts.join('')
}

export function maskText(text: string, rules: Rule[], keywords: string[]) {
  const letters = [...text]
  const offsets = new Map<number, number>()
  let utf16 = 0
  for (const [index, letter] of letters.entries()) {
    offsets.set(utf16, index)
    utf16 += letter.length
  }
  offsets.set(utf16, letters.length)

  const hits: Hit[] = []
  const add = (start: number, size: number, label: string) => {
    const from = offsets.get(start)
    const end = offsets.get(start + size)
    if (from !== undefined && end !== undefined && end > from) hits.push({start: from, end, labels: [label]})
  }
  for (const rule of rules) {
    for (const match of text.matchAll(rule.pattern)) add(match.index ?? 0, match[0].length, rule.label)
  }
  for (const keyword of keywords) {
    let start = text.indexOf(keyword)
    while (start >= 0) {
      add(start, keyword.length, '追加词')
      start = text.indexOf(keyword, start + 1)
    }
  }

  const merged: Hit[] = []
  for (const hit of hits.sort((a, b) => a.start - b.start || b.end - a.end)) {
    const previous = merged[merged.length - 1]
    if (previous && hit.start < previous.end) {
      previous.end = Math.max(previous.end, hit.end)
      previous.labels = [...new Set([...previous.labels, ...hit.labels])]
    } else {
      merged.push(hit)
    }
  }
  let cursor = 0
  const parts: string[] = []
  for (const hit of merged) {
    parts.push(letters.slice(cursor, hit.start).join(''), '■'.repeat(hit.end - hit.start))
    cursor = hit.end
  }
  parts.push(letters.slice(cursor).join(''))
  return {output: parts.join(''), spans: merged, masked: merged.reduce((count, hit) => count + hit.end - hit.start, 0)}
}
