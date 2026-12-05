import { evaluate } from '../domain/analysis'
import type { Item, Parameters, Person, Snapshot } from '../core/types'

export function createSnapshot(items: Item[], values: Parameters, scenario: string, people: Person[], peopleVersion: number): Snapshot {
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const parameters = { ...values }
  return {
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    scenario, parameters, inputs, peopleVersion,
    result: evaluate(items, parameters, people)
  }
}
