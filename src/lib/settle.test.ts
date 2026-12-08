import { describe, expect, it } from 'vitest'
import { minimizeTransfers, settle, splitAmount, type Expense, type Participant, type Trip } from './settle'
import { buildMessage } from './message'
import { sampleTrip } from './sample'
import { parseStoredTrip } from './storage'
import { formatAmountInput, parseNames, signedWon } from './format'

const people: Participant[] = [
  { id: 'a', name: '영규' },
  { id: 'b', name: '수현' },
  { id: 'c', name: '지수' },
  { id: 'd', name: '민수' },
]

function tripWith(expenses: Omit<Expense, 'id' | 'createdAt'>[]): Trip {
  return {
    title: '테스트 모임',
    participants: people,
    expenses: expenses.map((e, i) => ({ ...e, id: `e${i}`, createdAt: i })),
    account: { bank: '', number: '', holder: '' },
  }
}

function expectBalanced(result: ReturnType<typeof settle>) {
  const sum = result.people.reduce((acc, p) => acc + p.balance, 0)
  expect(sum).toBe(0)
  expect(result.residual).toBe(0)
  // 송금 금액 합 = 받을 돈 합 = 낼 돈 합
  const transferSum = result.transfers.reduce((acc, t) => acc + t.amount, 0)
  const credit = result.people.filter((p) => p.balance > 0).reduce((acc, p) => acc + p.balance, 0)
  expect(transferSum).toBe(credit)
  // 송금 후 모두 0이 되는지
  const net = new Map(result.people.map((p) => [p.id, p.balance]))
  for (const t of result.transfers) {
    net.set(t.fromId, (net.get(t.fromId) ?? 0) + t.amount)
    net.set(t.toId, (net.get(t.toId) ?? 0) - t.amount)
  }
  for (const value of net.values()) expect(value).toBe(0)
}

describe('splitAmount', () => {
  it('나누어떨어지면 똑같이 나눈다', () => {
    expect(splitAmount(30000, ['a', 'b', 'c'])).toEqual({ a: 10000, b: 10000, c: 10000 })
  })

  it('1원 단위 나머지는 앞사람부터 1원씩 더한다', () => {
    const shares = splitAmount(10000, ['a', 'b', 'c'])
    expect(shares).toEqual({ a: 3334, b: 3333, c: 3333 })
    expect(Object.values(shares).reduce((s, v) => s + v, 0)).toBe(10000)
  })

  it('중복 대상자는 한 번만 센다', () => {
    expect(splitAmount(9000, ['a', 'a', 'b'])).toEqual({ a: 4500, b: 4500 })
  })

  it('대상자가 없으면 아무도 부담하지 않는다', () => {
    expect(splitAmount(9000, [])).toEqual({})
  })
})

describe('settle', () => {
  it('샘플 정산: 총액·부담·송금이 맞는다', () => {
    const result = settle(sampleTrip())
    expect(result.total).toBe(954000)
    const byId = Object.fromEntries(result.people.map((p) => [p.name, p]))
    // 숙소 480,000 + 고기 180,000 = 660,000 (영규), 렌터카 260,000 (수현), 택시 34,000 (민수)
    expect(byId['영규'].paid).toBe(660000)
    expect(byId['수현'].paid).toBe(260000)
    expect(byId['지수'].paid).toBe(0)
    expect(byId['민수'].paid).toBe(34000)
    // 부담: 숙소·렌터카·고기 각 4등분 + 택시 3등분(지수·민수·영규, 나머지 1원은 첫 대상자 지수)
    expect(byId['영규'].owed).toBe(120000 + 65000 + 45000 + 11333)
    expect(byId['수현'].owed).toBe(120000 + 65000 + 45000)
    expect(byId['지수'].owed).toBe(120000 + 65000 + 45000 + 11334)
    expect(byId['민수'].owed).toBe(120000 + 65000 + 45000 + 11333)
    expectBalanced(result)
  })

  it('전원이 같은 금액을 냈으면 송금이 없다', () => {
    const result = settle(
      tripWith([
        { title: '숙소', amount: 40000, payerId: 'a', targetIds: ['a', 'b'] },
        { title: '식사', amount: 40000, payerId: 'b', targetIds: ['a', 'b'] },
      ]),
    )
    expect(result.transfers).toEqual([])
    expect(result.total).toBe(80000)
  })

  it('일부 인원만 대상으로 한 지출을 정확히 반영한다', () => {
    const result = settle(
      tripWith([{ title: '택시', amount: 30000, payerId: 'a', targetIds: ['a', 'b', 'c'] }]),
    )
    const byId = Object.fromEntries(result.people.map((p) => [p.name, p]))
    expect(byId['영규'].balance).toBe(20000)
    expect(byId['수현'].balance).toBe(-10000)
    expect(byId['지수'].balance).toBe(-10000)
    expect(byId['민수'].balance).toBe(0)
    expectBalanced(result)
  })

  it('송금은 참가자 수 - 1건을 넘지 않는다', () => {
    const result = settle(sampleTrip())
    expect(result.transfers.length).toBeLessThanOrEqual(people.length - 1)
    expectBalanced(result)
  })

  it('한 명이 모두 결제하면 나머지가 1/n씩 보낸다', () => {
    const result = settle(
      tripWith([{ title: '숙소', amount: 120000, payerId: 'a', targetIds: ['a', 'b', 'c', 'd'] }]),
    )
    expect(result.transfers).toHaveLength(3)
    for (const t of result.transfers) {
      expect(t.toName).toBe('영규')
      expect(t.amount).toBe(30000)
    }
  })

  it('나머지 1원이 생겨도 전체 합은 0으로 맞는다', () => {
    const result = settle(
      tripWith([
        { title: '커피', amount: 10001, payerId: 'a', targetIds: ['a', 'b', 'c'] },
        { title: '주차', amount: 5002, payerId: 'b', targetIds: ['a', 'b', 'c'] },
      ]),
    )
    expectBalanced(result)
  })

  it('없는 참가자를 가리키는 지출은 무시한다', () => {
    const result = settle(
      tripWith([{ title: '유령', amount: 50000, payerId: 'zzz', targetIds: ['zzz'] }]),
    )
    expect(result.total).toBe(0)
    expect(result.transfers).toEqual([])
  })

  it('금액 0원 지출은 계산에서 빠진다', () => {
    const result = settle(
      tripWith([{ title: '공짜', amount: 0, payerId: 'a', targetIds: ['a', 'b'] }]),
    )
    expect(result.total).toBe(0)
  })

  it('큰 금액과 여러 건에서도 부호가 뒤집히지 않는다', () => {
    const result = settle(
      tripWith([
        { title: '항공권', amount: 1519754, payerId: 'a', targetIds: ['a', 'b'] },
        { title: '호텔', amount: 823000, payerId: 'b', targetIds: ['a', 'b'] },
        { title: '렌터카', amount: 217450, payerId: 'a', targetIds: ['a', 'b'] },
        { title: '식사', amount: 98600, payerId: 'b', targetIds: ['a', 'b'] },
      ]),
    )
    expectBalanced(result)
    expect(result.total).toBe(2658804)
  })
})

describe('minimizeTransfers', () => {
  it('빚이 전혀 없으면 빈 배열', () => {
    expect(
      minimizeTransfers([
        { id: 'a', name: 'A', paid: 0, owed: 0, balance: 0 },
        { id: 'b', name: 'B', paid: 0, owed: 0, balance: 0 },
      ]),
    ).toEqual([])
  })

  it('복잡한 채권·채무도 0으로 정리한다', () => {
    const result = minimizeTransfers([
      { id: 'a', name: 'A', paid: 0, owed: 0, balance: 5000 },
      { id: 'b', name: 'B', paid: 0, owed: 0, balance: -2000 },
      { id: 'c', name: 'C', paid: 0, owed: 0, balance: -3000 },
      { id: 'd', name: 'D', paid: 0, owed: 0, balance: 0 },
    ])
    expect(result).toHaveLength(2)
    expect(result.every((t) => t.toId === 'a')).toBe(true)
  })
})

describe('message', () => {
  it('총 지출·항목·송금·계좌가 모두 들어간다', () => {
    const trip = sampleTrip()
    trip.account = { bank: '국민은행', number: '123456-78-901234', holder: '임영규' }
    const text = buildMessage(trip, settle(trip))
    expect(text).toContain('시드니 여행')
    expect(text).toContain('총 지출 954,000원 · 4명')
    expect(text).toContain('1. 숙소 480,000원 — 영규 결제')
    expect(text).toContain('택시 34,000원 — 민수 결제 (지수·민수·영규만)')
    expect(text).toContain('[송금 안내]')
    expect(text).toContain('계좌: 국민은행 123456-78-901234 (임영규)')
  })

  it('지출이 없으면 안내 문구만 나온다', () => {
    const trip = { ...sampleTrip(), expenses: [] }
    expect(buildMessage(trip, settle(trip))).toContain('아직 지출 내역이 없어요.')
  })

  it('계좌번호가 비면 은행만 적혀 있어도 계좌 줄이 없다', () => {
    const trip = sampleTrip()
    trip.account = { bank: '국민은행', number: '', holder: '임영규' }
    expect(buildMessage(trip, settle(trip))).not.toContain('계좌:')
  })

  it('은행 없이 계좌번호만 있어도 계좌 줄이 나온다', () => {
    const trip = sampleTrip()
    trip.account = { bank: '', number: '123-456', holder: '' }
    expect(buildMessage(trip, settle(trip))).toContain('계좌: 123-456')
  })
})

describe('helpers', () => {
  it('이름 입력을 쉼표·줄바꿈으로 나눈다', () => {
    expect(parseNames('영규, 수현\n지수,민수 ,')).toEqual(['영규', '수현', '지수', '민수'])
  })

  it('금액 입력에 콤마를 넣는다', () => {
    expect(formatAmountInput('1234567')).toBe('1,234,567')
    expect(formatAmountInput('00012000')).toBe('12,000')
  })

  it('차액 부호 표기', () => {
    expect(signedWon(0)).toBe('0원')
    expect(signedWon(12000)).toBe('+12,000원')
    expect(signedWon(-12000)).toBe('-12,000원')
  })
})

describe('storage', () => {
  it('깨진 JSON은 빈 정산이 된다', () => {
    const trip = parseStoredTrip('{not json')
    expect(trip.participants).toEqual([])
    expect(trip.expenses).toEqual([])
  })

  it('저장된 정산을 복원하고 없는 참가자를 가리키는 지출은 대상자에서 뺀다', () => {
    const raw = JSON.stringify({
      title: '복원 테스트',
      participants: [{ id: 'a', name: '영규' }],
      expenses: [
        { id: 'e1', title: '숙소', amount: 10000, payerId: 'a', targetIds: ['a'], createdAt: 1 },
        { id: 'e2', title: '유령', amount: 10000, payerId: 'ghost', targetIds: ['ghost'], createdAt: 2 },
      ],
      account: { bank: '국민', number: '123', holder: '임영규' },
    })
    const trip = parseStoredTrip(raw)
    expect(trip.title).toBe('복원 테스트')
    expect(trip.expenses).toHaveLength(2)
    expect(trip.expenses[0].targetIds).toEqual(['a'])
    expect(trip.account.holder).toBe('임영규')
  })
})
