import { describe, expect, it } from 'vitest'
import { profileProgress } from './profile-progress'

describe('profileProgress', () => {
  it('counts the avatar as step 1 of 4', () => {
    expect(profileProgress(false, 0, 3)).toEqual({ label: 'Profilo, 1 di 4', progress: '1/4', percent: 25 })
  })

  it('continues the same numbering on the questions', () => {
    expect(profileProgress(true, 0, 3)).toEqual({ label: 'Profilo, 2 di 4', progress: '2/4', percent: 50 })
    expect(profileProgress(true, 2, 3)).toEqual({ label: 'Profilo, 4 di 4', progress: '4/4', percent: 100 })
  })
})
