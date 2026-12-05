import type { Handoff, Snapshot } from '../core/types'

export function publicationCheck(run: Snapshot) {
  const { scope, contacts, references } = run.parameters
  if (scope !== '公开候选' || contacts !== '遮盖' || references !== '遮盖') {
    return '内部校读方案只能在浏览器内复核。签发前请选择公开候选，并启用联络方式和登记码两项遮盖。'
  }
  if (!run.result.findings.length) return '请先生成包含公开候选卷段的遮盖预览。'
  return ''
}

// 签发前核对：认人规则在演算后有更新时，相关待签稿先停签，重算以后再签。
export function signingCheck(run: Snapshot, peopleVersion: number) {
  if (run.peopleVersion !== peopleVersion) return '认人规则已更新，这份待签稿先停签，请回遮盖预演重算后再签发。'
  return ''
}

// 凭证上的称呼只写代称，原称呼留在馆内；已签发的旧凭证按演算快照原样导出。
export function publicationExport(run: Snapshot, handoff: Handoff) {
  return {
    at: run.at,
    handoffAt: handoff.at,
    peopleVersion: run.peopleVersion,
    preview: run.result.findings.map(({ detail, value, mentions }, index) => ({
      order: index + 1,
      text: detail,
      intervals: value,
      speakers: [...new Set((mentions ?? []).map(mention => mention.codename))],
    })),
  }
}
