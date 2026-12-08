import type { Trip } from './settle'
import { emptyTrip } from './sample'

const STORAGE_KEY = 'trip-split:v1'

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

/** 저장된 값이 지금 앱이 이해할 수 있는 모양인지 확인하고, 아니면 빈 정산으로 시작한다. */
export function parseStoredTrip(raw: string | null): Trip {
  if (!raw) return emptyTrip()
  try {
    const data = JSON.parse(raw) as Partial<Trip>
    if (!data || !Array.isArray(data.participants) || !Array.isArray(data.expenses)) {
      return emptyTrip()
    }
    const participants = data.participants
      .filter((p) => p && isString(p.id) && isString(p.name))
      .map((p) => ({ id: p.id, name: p.name }))
    const ids = new Set(participants.map((p) => p.id))
    const expenses = data.expenses
      .filter(
        (e) =>
          e &&
          isString(e.id) &&
          isString(e.title) &&
          isString(e.payerId) &&
          Array.isArray(e.targetIds) &&
          Number.isFinite(e.amount),
      )
      .map((e) => ({
        id: e.id,
        title: e.title,
        amount: Math.max(0, Math.round(e.amount)),
        payerId: ids.has(e.payerId) ? e.payerId : participants[0]?.id ?? '',
        targetIds: e.targetIds.filter((id): id is string => isString(id) && ids.has(id)),
        createdAt: Number.isFinite(e.createdAt) ? e.createdAt : 0,
      }))
    return {
      title: isString(data.title) ? data.title : '',
      participants,
      expenses,
      account: {
        bank: isString(data.account?.bank) ? data.account.bank : '',
        number: isString(data.account?.number) ? data.account.number : '',
        holder: isString(data.account?.holder) ? data.account.holder : '',
      },
    }
  } catch {
    return emptyTrip()
  }
}

export function loadTrip(): Trip {
  try {
    return parseStoredTrip(localStorage.getItem(STORAGE_KEY))
  } catch {
    return emptyTrip()
  }
}

export function saveTrip(trip: Trip): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trip))
  } catch {
    /* 저장 공간이 막혀 있어도 계산은 계속된다 */
  }
}

export function clearTrip(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}
