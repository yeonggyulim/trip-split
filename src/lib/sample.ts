import type { Trip } from './settle'

export function emptyTrip(): Trip {
  return {
    title: '',
    participants: [],
    expenses: [],
    account: { bank: '', number: '', holder: '' },
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

/** 샘플: 시드니 여행 4명 · 지출 4건 */
export function sampleTrip(): Trip {
  const people = ['영규', '수현', '지수', '민수']
  const participants = people.map((name, index) => ({ id: `sample_p${index}`, name }))
  const now = Date.now()
  const all = participants.map((p) => p.id)
  const expenses = [
    { title: '숙소', amount: 480000, payerId: 'sample_p0', targetIds: all },
    { title: '렌터카', amount: 260000, payerId: 'sample_p1', targetIds: all },
    { title: '고기 저녁', amount: 180000, payerId: 'sample_p0', targetIds: all },
    { title: '택시', amount: 34000, payerId: 'sample_p3', targetIds: ['sample_p2', 'sample_p3', 'sample_p0'] },
  ].map((expense, index) => ({
    id: `sample_e${index}`,
    createdAt: now + index,
    ...expense,
  }))
  return {
    title: '시드니 여행',
    participants,
    expenses,
    account: { bank: '', number: '', holder: '' },
  }
}
