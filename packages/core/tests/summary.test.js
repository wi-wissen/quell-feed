import { expect, it } from 'vitest'
import { summaryParts } from '../src/summary.js'

it('separates the lead from the points, also halfway through', () => {
  expect(summaryParts('It rained.\n\n- **Roofs** leaked\n- Nobody minded\n-')).toEqual({
    lead: 'It rained.',
    points: ['Roofs leaked', 'Nobody minded'],
  })
})

it('shows an older summary as one paragraph', () => {
  expect(summaryParts('One. Two.')).toEqual({ lead: 'One. Two.', points: [] })
  expect(summaryParts(null)).toEqual({ lead: '', points: [] })
})
