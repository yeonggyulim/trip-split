import type { Settlement, Trip } from './settle'
import { formatNumber, won } from './format'

/** 카카오톡 단톡방에 그대로 붙여넣을 정산 메시지 */
export function buildMessage(trip: Trip, settlement: Settlement): string {
  const title = trip.title.trim() || '모임 정산'
  const lines: string[] = []

  lines.push(`💸 ${title} 정산`)
  lines.push('')
  if (trip.expenses.length === 0 || settlement.total === 0) {
    lines.push('아직 지출 내역이 없어요.')
    return lines.join('\n')
  }

  lines.push(`총 지출 ${won(settlement.total)} · ${trip.participants.length}명`)
  lines.push(`1인당 평균 ${won(Math.round(settlement.total / Math.max(1, trip.participants.length)))}`)
  lines.push('')
  lines.push('[지출 내역]')
  const nameOf = new Map(trip.participants.map((p) => [p.id, p.name]))
  trip.expenses.forEach((expense, index) => {
    const payer = nameOf.get(expense.payerId) ?? '미지정'
    const targets = expense.targetIds.filter((id) => nameOf.has(id))
    const scope =
      targets.length === trip.participants.length && trip.participants.length > 0
        ? ''
        : ` (${targets.map((id) => nameOf.get(id)).join('·')}만)`
    lines.push(`${index + 1}. ${expense.title.trim() || '지출'} ${won(expense.amount)} — ${payer} 결제${scope}`)
  })
  lines.push('')

  const receivers = settlement.people.filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance)
  const payers = settlement.people.filter((p) => p.balance < 0).sort((a, b) => a.balance - b.balance)
  if (receivers.length > 0 || payers.length > 0) {
    lines.push('[정산 결과]')
    settlement.people.forEach((p) => {
      const state = p.balance > 0 ? '받을 돈' : p.balance < 0 ? '낼 돈' : '정산 완료'
      const amount = p.balance > 0 ? won(p.balance) : p.balance < 0 ? won(-p.balance) : '0원'
      lines.push(`· ${p.name}: ${state} ${amount}`)
    })
    lines.push('')
  }

  lines.push('[송금 안내]')
  if (settlement.transfers.length === 0) {
    lines.push('· 보낼 돈이 없어요. 깔끔하게 끝!')
  } else {
    settlement.transfers.forEach((t, index) => {
      lines.push(`${index + 1}. ${t.fromName} → ${t.toName} ${won(t.amount)}`)
    })
  }

  const { bank, number, holder } = trip.account
  const hasAccount = number.trim().length > 0
  if (hasAccount) {
    lines.push('')
    const account = [bank.trim(), number.trim()].filter(Boolean).join(' ')
    lines.push(`계좌: ${account}${holder.trim() ? ` (${holder.trim()})` : ''}`)
  }

  return lines.join('\n')
}

/** 화면 요약용 짧은 문구 */
export function transferHeadline(settlement: Settlement): string {
  if (settlement.total === 0) return '지출을 추가하면 송금 안내가 나옵니다'
  if (settlement.transfers.length === 0) return '보낼 돈 없이 딱 맞았어요'
  return `송금 ${settlement.transfers.length}건이면 끝나요 · 총 ${formatNumber(settlement.total)}원`
}
