import { describe, expect, it } from 'vitest'
import { textShape } from './text-fit'

describe('textShape', () => {
  it('measures the longest word and counts words', () => {
    expect(textShape('Sei dentro, Massimiliano Quattrocchi.')).toEqual({ '--longest': 12, '--words': 4 })
  })

  it('treats a single short name as one word', () => {
    expect(textShape('  Anna ')).toEqual({ '--longest': 4, '--words': 1 })
  })

  it('never divides by zero on empty text', () => {
    expect(textShape('')).toEqual({ '--longest': 1, '--words': 1 })
  })
})
