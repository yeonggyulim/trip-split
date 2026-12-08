export type Participant = {
  id: string
  name: string
}

export type Expense = {
  id: string
  title: string
  amount: number
  payerId: string
  /** 이 지출을 나눠 낼 참가자 id 목록 */
  targetIds: string[]
  /** 정렬용 생성 시각 */
  createdAt: number
}

export type Account = {
  bank: string
  number: string
  holder: string
}

export type Trip = {
  title: string
  participants: Participant[]
  expenses: Expense[]
  account: Account
}

export type PersonSummary = {
  id: string
  name: string
  /** 이 사람이 실제로 결제한 금액 */
  paid: number
  /** 이 사람이 부담해야 하는 금액 */
  owed: number
  /** paid - owed. 양수면 받을 돈, 음수면 낼 돈 */
  balance: number
}

export type Transfer = {
  fromId: string
  fromName: string
  toId: string
  toName: string
  amount: number
}

export type Settlement = {
  total: number
  people: PersonSummary[]
  transfers: Transfer[]
  /** 송금이 끝난 뒤 남는 오차(원). 항상 0이어야 한다. */
  residual: number
}

/** 금액을 대상자 수로 나눠 1원 단위까지 정확히 배분한다. 나머지는 앞사람부터 1원씩. */
export function splitAmount(amount: number, targetIds: string[]): Record<string, number> {
  const unique = [...new Set(targetIds)]
  const total = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0))
  const shares: Record<string, number> = {}
  if (unique.length === 0) return shares
  const base = Math.floor(total / unique.length)
  const rest = total - base * unique.length
  unique.forEach((id, index) => {
    shares[id] = base + (index < rest ? 1 : 0)
  })
  return shares
}

/**
 * 참가자별 결제액·부담액·차액을 구하고, 차액만으로 최소에 가까운 송금 목록을 만든다.
 * 존재하지 않는 참가자를 가리키는 지출은 계산에서 제외한다.
 */
export function settle(trip: Trip): Settlement {
  const ids = new Set(trip.participants.map((p) => p.id))
  const paidMap = new Map<string, number>()
  const owedMap = new Map<string, number>()
  trip.participants.forEach((p) => {
    paidMap.set(p.id, 0)
    owedMap.set(p.id, 0)
  })

  let total = 0
  for (const expense of trip.expenses) {
    const amount = Math.max(0, Math.round(Number(expense.amount) || 0))
    const targets = expense.targetIds.filter((id) => ids.has(id))
    if (amount === 0 || targets.length === 0) continue
    if (ids.has(expense.payerId)) {
      paidMap.set(expense.payerId, (paidMap.get(expense.payerId) ?? 0) + amount)
    }
    total += amount
    const shares = splitAmount(amount, targets)
    for (const [id, share] of Object.entries(shares)) {
      owedMap.set(id, (owedMap.get(id) ?? 0) + share)
    }
  }

  const people: PersonSummary[] = trip.participants.map((p) => {
    const paid = paidMap.get(p.id) ?? 0
    const owed = owedMap.get(p.id) ?? 0
    return { id: p.id, name: p.name, paid, owed, balance: paid - owed }
  })

  const transfers = minimizeTransfers(people)
  const residual = people.reduce((sum, p) => sum + p.balance, 0)
  return { total, people, transfers, residual }
}

/**
 * 받을 사람과 낼 사람을 큰 금액끼리 짝지어 송금 횟수를 줄인다.
 * (사람 수 - 1)건을 넘지 않는다.
 */
export function minimizeTransfers(people: PersonSummary[]): Transfer[] {
  type Bucket = { id: string; name: string; remaining: number }
  const debtors: Bucket[] = people
    .filter((p) => p.balance < 0)
    .map((p) => ({ id: p.id, name: p.name, remaining: -p.balance }))
    .sort((a, b) => b.remaining - a.remaining)
  const creditors: Bucket[] = people
    .filter((p) => p.balance > 0)
    .map((p) => ({ id: p.id, name: p.name, remaining: p.balance }))
    .sort((a, b) => b.remaining - a.remaining)

  const transfers: Transfer[] = []
  let d = 0
  let c = 0
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d]
    const creditor = creditors[c]
    const amount = Math.min(debtor.remaining, creditor.remaining)
    if (amount > 0) {
      transfers.push({
        fromId: debtor.id,
        fromName: debtor.name,
        toId: creditor.id,
        toName: creditor.name,
        amount,
      })
    }
    debtor.remaining -= amount
    creditor.remaining -= amount
    if (debtor.remaining === 0) d += 1
    if (creditor.remaining === 0) c += 1
  }
  return transfers
}

/** 한 사람이 낸 금액(1인당 부담금) 미리보기 */
export function previewShare(amount: number, targetIds: string[]): number {
  const shares = splitAmount(amount, targetIds)
  const values = Object.values(shares)
  if (values.length === 0) return 0
  return Math.max(...values)
}
