/** One numbered path for the profile: the avatar is step 1, then one step per question. */
export function profileProgress(avatarComplete: boolean, questionStep: number, questionCount: number): { label: string; progress: string; percent: number } {
  const total = questionCount + 1
  const current = avatarComplete ? questionStep + 2 : 1
  return { label: `Profilo, ${current} di ${total}`, progress: `${current}/${total}`, percent: (current / total) * 100 }
}
