import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { find, uiIcon } from './data'
import { controls, details, modifiers, parts, problems, questions, ranks, statuses, topics, typeBuffs } from './faq'

test('links in the FAQ lead to wiki entries', () => {
  const texts = [...questions.flatMap(({ answer, list = [] }) => [answer, ...list]), ...controls.map(({ keys }) => keys), ...[...modifiers, ...problems, ...details].map(({ text }) => text)]
  for (const text of texts) for (const [, name] of text.matchAll(/\[([^\]]+)\]/g)) assert.ok(parts(`[${name}]`).some(part => typeof part !== 'string' && 'entry' in part), name)
  for (const { path } of statuses) if (path) assert.equal(find(path.split('/')[3])?.kind, 'effect', path)
  for (const { pack } of typeBuffs) assert.equal(find(pack.toLowerCase() + '-pack')?.kind, 'pack', pack)
})

test('questions have their own address and a topic', () => {
  assert.equal(new Set(questions.map(({ id }) => id)).size, questions.length)
  for (const { id, topic } of questions) assert.ok(topics.includes(topic), id)
})

test('more trophies never cost rating, a higher rank never gains more', () => {
  ranks.forEach(({ name, icon, change }, n) => {
    assert.equal(change.length, 11, name)
    assert.ok(uiIcon(icon), icon)
    change.forEach((value, trophies) => assert.ok((!trophies || value > change[trophies - 1]) && (!n || value <= ranks[n - 1].change[trophies]), `${name} ${trophies}`))
  })
})
