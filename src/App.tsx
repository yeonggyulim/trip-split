import { useEffect, useMemo, useState } from 'react'
import { settle, splitAmount, type Expense, type Trip } from './lib/settle'
import {
  copyText,
  digitsOnly,
  formatAmountInput,
  formatNumber,
  parseNames,
  signedWon,
  won,
} from './lib/format'
import { buildMessage, transferHeadline } from './lib/message'
import { emptyTrip, sampleTrip, uid } from './lib/sample'
import { loadTrip, saveTrip } from './lib/storage'
import './styles.css'

type Draft = {
  title: string
  amount: string
  payerId: string
  targetIds: string[]
}

const emptyDraft: Draft = { title: '', amount: '', payerId: '', targetIds: [] }

export default function App() {
  const [trip, setTrip] = useState<Trip>(() => loadTrip())
  const [namesInput, setNamesInput] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    saveTrip(trip)
  }, [trip])

  const settlement = useMemo(() => settle(trip), [trip])
  const message = useMemo(() => buildMessage(trip, settlement), [trip, settlement])

  const participantIds = useMemo(() => trip.participants.map((p) => p.id), [trip.participants])
  const effectivePayerId = participantIds.includes(draft.payerId)
    ? draft.payerId
    : participantIds[0] ?? ''

  // 참가자가 바뀌면 작성 중인 지출의 대상자를 맞춰 준다 (새로 추가된 사람은 자동 포함, 나간 사람은 제외)
  useEffect(() => {
    setDraft((prev) => {
      const kept = prev.targetIds.filter((id) => participantIds.includes(id))
      if (kept.length === 0 && participantIds.length > 0) {
        return { ...prev, targetIds: participantIds }
      }
      if (kept.length !== prev.targetIds.length) {
        return { ...prev, targetIds: kept }
      }
      return prev
    })
  }, [participantIds])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  function addParticipants() {
    const names = parseNames(namesInput)
    if (names.length === 0) {
      setToast('추가할 이름을 입력해 주세요')
      return
    }
    const existing = new Set(trip.participants.map((p) => p.name))
    const fresh = names.filter((name) => {
      if (existing.has(name)) return false
      existing.add(name)
      return true
    })
    if (fresh.length === 0) {
      setToast('이미 있는 이름이에요')
      return
    }
    const created = fresh.map((name) => ({ id: uid('p'), name }))
    setTrip((prev) => ({
      ...prev,
      participants: [...prev.participants, ...created],
    }))
    // 새로 들어온 사람은 다음 지출의 정산 대상에 기본으로 넣어 준다
    setDraft((prev) => ({ ...prev, targetIds: [...prev.targetIds, ...created.map((p) => p.id)] }))
    setNamesInput('')
    setToast(`${fresh.length}명을 추가했어요`)
  }

  function removeParticipant(id: string) {
    const person = trip.participants.find((p) => p.id === id)
    if (!person) return
    const paidCount = trip.expenses.filter((e) => e.payerId === id).length
    if (
      paidCount > 0 &&
      !window.confirm(
        `${person.name} 님이 결제한 지출 ${paidCount}건도 함께 삭제됩니다. 계속할까요?`,
      )
    ) {
      return
    }
    setTrip((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      expenses: prev.expenses
        .filter((e) => e.payerId !== id)
        .map((e) => ({ ...e, targetIds: e.targetIds.filter((tid) => tid !== id) }))
        .filter((e) => e.targetIds.length > 0),
    }))
  }

  function toggleTarget(id: string) {
    setDraft((prev) => ({
      ...prev,
      targetIds: prev.targetIds.includes(id)
        ? prev.targetIds.filter((tid) => tid !== id)
        : [...prev.targetIds, id],
    }))
  }

  function toggleAllTargets() {
    setDraft((prev) => ({
      ...prev,
      targetIds: prev.targetIds.length === participantIds.length ? [] : participantIds,
    }))
  }

  function addExpense() {
    const amount = Number(digitsOnly(draft.amount))
    const title = draft.title.trim()
    if (!title) {
      setFormError('항목명을 입력해 주세요 (예: 숙소, 고기, 택시)')
      return
    }
    if (!amount) {
      setFormError('금액을 입력해 주세요')
      return
    }
    if (!effectivePayerId) {
      setFormError('결제한 사람을 골라 주세요')
      return
    }
    if (draft.targetIds.length === 0) {
      setFormError('정산할 사람을 한 명 이상 골라 주세요')
      return
    }
    const expense: Expense = {
      id: uid('e'),
      title,
      amount,
      payerId: effectivePayerId,
      targetIds: [...draft.targetIds],
      createdAt: Date.now(),
    }
    setTrip((prev) => ({ ...prev, expenses: [...prev.expenses, expense] }))
    setDraft({ ...emptyDraft, payerId: effectivePayerId, targetIds: participantIds })
    setFormError('')
  }

  function removeExpense(id: string) {
    setTrip((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }))
  }

  function loadSample() {
    setTrip(sampleTrip())
    setDraft(emptyDraft)
    setFormError('')
    setToast('샘플 정산을 채웠어요. 지출을 눌러 확인해 보세요')
  }

  function resetAll() {
    if (!window.confirm('지금 정산을 모두 지우고 새로 시작할까요? 저장된 내용도 사라집니다.')) return
    setTrip(emptyTrip())
    setDraft(emptyDraft)
    setFormError('')
    setToast('새 정산을 시작했어요')
  }

  async function copyMessage() {
    const ok = await copyText(message)
    if (ok) {
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
      setToast('정산 메시지를 복사했어요! 카톡에 붙여넣으세요 💬')
    } else {
      setToast('복사가 막혔어요. 미리보기를 길게 눌러 직접 복사해 주세요')
    }
  }

  const draftAmount = Number(digitsOnly(draft.amount))
  const draftTargets = draft.targetIds.length > 0 ? draft.targetIds : []
  const draftShares = splitAmount(draftAmount, draftTargets)
  const draftShareValues = Object.values(draftShares)
  const perPerson = draftShareValues.length > 0 ? Math.max(...draftShareValues) : 0
  const shareHasRemainder =
    draftAmount > 0 && draftTargets.length > 0 && draftAmount % draftTargets.length !== 0
  const nameOf = (id: string) => trip.participants.find((p) => p.id === id)?.name ?? '?'
  const average = settlement.total / Math.max(1, trip.participants.length)
  const canCopy = settlement.total > 0

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-inner">
          <span className="hero-badge">💸 브라우저에서만 계산 · 서버 저장 없음</span>
          <h1>
            모임·여행 <span className="accent">정산기</span>
          </h1>
          <p>
            지출만 넣으면 <strong>누가 누구에게 얼마</strong> 보낼지 최소 송금 횟수로 정리해요.
            <br className="wide-only" /> 카톡 단톡방에 그대로 붙여넣을 정산 메시지까지 원클릭 복사.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn ghost-light" onClick={loadSample}>
              샘플로 체험
            </button>
            <button type="button" className="btn ghost-light" onClick={resetAll}>
              새 정산
            </button>
          </div>
        </div>
      </header>

      <main className="layout">
        <div className="column">
          <section className="card">
            <div className="card-head">
              <h2>
                <span className="step">1</span> 모임 · 참가자
              </h2>
              <span className="muted">{trip.participants.length}명</span>
            </div>

            <label className="field">
              <span className="label">모임 이름</span>
              <input
                type="text"
                value={trip.title}
                placeholder="예: 시드니 여행 / 토요일 모임"
                onChange={(e) => setTrip((prev) => ({ ...prev, title: e.target.value }))}
              />
            </label>

            {trip.participants.length > 0 && (
              <div className="chips">
                {trip.participants.map((p) => (
                  <span className="chip" key={p.id}>
                    {p.name}
                    <button
                      type="button"
                      aria-label={`${p.name} 삭제`}
                      onClick={() => removeParticipant(p.id)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="inline-form">
              <input
                type="text"
                value={namesInput}
                placeholder="이름을 쉼표로 한 번에 (예: 영규, 수현, 지수, 민수)"
                onChange={(e) => setNamesInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    addParticipants()
                  }
                }}
              />
              <button type="button" className="btn primary" onClick={addParticipants}>
                추가
              </button>
            </div>
            <p className="hint">쉼표(,)나 줄바꿈으로 여러 명을 한 번에 추가할 수 있어요.</p>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>
                <span className="step">2</span> 지출 내역
              </h2>
              <span className="muted">{trip.expenses.length}건</span>
            </div>

            {trip.participants.length === 0 ? (
              <p className="empty">먼저 참가자를 추가해 주세요. 이름만 있으면 바로 시작할 수 있어요.</p>
            ) : (
              <>
                <div className="expense-form">
                  <div className="row-2">
                    <label className="field">
                      <span className="label">결제한 사람</span>
                      <select
                        value={effectivePayerId}
                        onChange={(e) => setDraft((prev) => ({ ...prev, payerId: e.target.value }))}
                      >
                        {trip.participants.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="field">
                      <span className="label">금액 (원)</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.amount}
                        placeholder="0"
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, amount: formatAmountInput(e.target.value) }))
                        }
                      />
                    </label>
                  </div>

                  <label className="field">
                    <span className="label">항목명</span>
                    <input
                      type="text"
                      value={draft.title}
                      placeholder="예: 숙소, 고기, 택시"
                      onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addExpense()
                        }
                      }}
                    />
                  </label>

                  <div className="field">
                    <div className="label-row">
                      <span className="label">정산 대상자</span>
                      <button type="button" className="text-btn" onClick={toggleAllTargets}>
                        {draft.targetIds.length === participantIds.length ? '전체 해제' : '전체 선택'}
                      </button>
                    </div>
                    <div className="chips selectable">
                      {trip.participants.map((p) => {
                        const active = draft.targetIds.includes(p.id)
                        return (
                          <label key={p.id} className={`check-chip${active ? ' on' : ''}`}>
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleTarget(p.id)}
                            />
                            {p.name}
                          </label>
                        )
                      })}
                    </div>
                    <p className={`share-preview${draftAmount > 0 && draftTargets.length > 0 ? ' show' : ''}`}>
                      1인당 약 <strong>{won(perPerson)}</strong>
                      <span className="muted">
                        {' '}
                        · {draftTargets.length}명이 나눠 부담
                        {shareHasRemainder ? ' (나머지 1원은 앞사람부터)' : ''}
                      </span>
                    </p>
                  </div>

                  {formError && <p className="error">{formError}</p>}

                  <button type="button" className="btn primary wide" onClick={addExpense}>
                    + 지출 추가
                  </button>
                </div>

                <ul className="expense-list">
                  {trip.expenses.length === 0 && (
                    <li className="empty">아직 지출이 없어요. 위에서 첫 지출을 추가해 보세요.</li>
                  )}
                  {trip.expenses.map((expense) => {
                    const targets = expense.targetIds.filter((id) =>
                      trip.participants.some((p) => p.id === id),
                    )
                    const all = targets.length === trip.participants.length
                    return (
                      <li className="expense-item" key={expense.id}>
                        <div className="expense-main">
                          <div className="expense-title">
                            {expense.title}
                            <span className="expense-amount">{won(expense.amount)}</span>
                          </div>
                          <div className="expense-sub">
                            {nameOf(expense.payerId)} 결제 ·{' '}
                            {all ? '전체' : targets.map(nameOf).join(', ')} {targets.length}명
                          </div>
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label={`${expense.title} 삭제`}
                          onClick={() => removeExpense(expense.id)}
                        >
                          ×
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </section>
        </div>

        <div className="column">
          <section className="card result-card">
            <div className="card-head">
              <h2>
                <span className="step">3</span> 정산 결과
              </h2>
            </div>

            <div className="stats">
              <div className="stat">
                <span className="stat-label">총 지출</span>
                <strong>{won(settlement.total)}</strong>
              </div>
              <div className="stat">
                <span className="stat-label">1인당 평균</span>
                <strong>{settlement.total > 0 ? won(Math.round(average)) : '0원'}</strong>
              </div>
              <div className="stat">
                <span className="stat-label">송금</span>
                <strong>{settlement.transfers.length}건</strong>
              </div>
            </div>
            <p className="headline">{transferHeadline(settlement)}</p>

            {settlement.total > 0 && (
              <>
                <div className="people">
                  {settlement.people.map((p) => (
                    <div className="person" key={p.id}>
                      <span className="avatar">{p.name.slice(0, 1)}</span>
                      <div className="person-main">
                        <span className="person-name">{p.name}</span>
                        <span className="person-sub">
                          냄 {formatNumber(p.paid)}원 · 부담 {formatNumber(p.owed)}원
                        </span>
                      </div>
                      <span
                        className={`badge ${
                          p.balance > 0 ? 'plus' : p.balance < 0 ? 'minus' : 'zero'
                        }`}
                      >
                        {signedWon(p.balance)}
                      </span>
                    </div>
                  ))}
                </div>

                <h3 className="sub-title">송금하면 끝</h3>
                {settlement.transfers.length === 0 ? (
                  <p className="empty">서로 주고받을 돈이 없어요. 정산 끝!</p>
                ) : (
                  <ol className="transfers">
                    {settlement.transfers.map((t, index) => (
                      <li key={`${t.fromId}-${t.toId}-${index}`}>
                        <span className="who from">{t.fromName}</span>
                        <span className="arrow">→</span>
                        <span className="who to">{t.toName}</span>
                        <strong className="amount">{won(t.amount)}</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
            {settlement.total === 0 && (
              <p className="empty">지출을 추가하면 각자 낼 돈과 송금 안내가 바로 나옵니다.</p>
            )}
          </section>

          <section className="card message-card">
            <div className="card-head">
              <h2>
                <span className="step">4</span> 카톡으로 보내기
              </h2>
            </div>

            <div className="row-3">
              <label className="field">
                <span className="label">은행 (선택)</span>
                <input
                  type="text"
                  value={trip.account.bank}
                  placeholder="국민은행"
                  onChange={(e) =>
                    setTrip((prev) => ({
                      ...prev,
                      account: { ...prev.account, bank: e.target.value },
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="label">계좌번호 (선택)</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={trip.account.number}
                  placeholder="123-456-789012"
                  onChange={(e) =>
                    setTrip((prev) => ({
                      ...prev,
                      account: { ...prev.account, number: e.target.value },
                    }))
                  }
                />
              </label>
              <label className="field">
                <span className="label">예금주 (선택)</span>
                <input
                  type="text"
                  value={trip.account.holder}
                  placeholder="임영규"
                  onChange={(e) =>
                    setTrip((prev) => ({
                      ...prev,
                      account: { ...prev.account, holder: e.target.value },
                    }))
                  }
                />
              </label>
            </div>

            <pre className="preview" aria-label="정산 메시지 미리보기">
              {message}
            </pre>

            <button
              type="button"
              className={`btn primary wide copy${copied ? ' done' : ''}`}
              onClick={copyMessage}
              disabled={!canCopy}
            >
              {copied ? '✓ 복사 완료!' : '💬 정산 메시지 복사'}
            </button>
            <p className="hint">
              카카오톡 단톡방에 붙여넣으면 지출 내역과 송금 안내가 한 번에 정리됩니다. 계좌를 비우면 송금
              안내만 나가요.
            </p>
          </section>
        </div>
      </main>

      <section className="info" aria-labelledby="how-title">
        <h2 id="how-title">정산, 이렇게 하면 끝</h2>
        <ol className="steps">
          <li>
            <strong>참가자 추가</strong>
            <span>이름을 쉼표로 한 번에 넣어요.</span>
          </li>
          <li>
            <strong>지출 입력</strong>
            <span>결제자·금액·나눌 사람만 고르면 돼요.</span>
          </li>
          <li>
            <strong>카톡 복사</strong>
            <span>최소 송금 안내를 단톡방에 붙여넣기.</span>
          </li>
        </ol>

        <div className="faq">
          <details>
            <summary>1원 단위 나머지는 어떻게 되나요?</summary>
            <p>
              나눠떨어지지 않는 금액은 정산 대상자 순서대로 1원씩 더해 배분해요. 그래서 각자 부담액의 합이
              총 지출과 정확히 같아집니다. (예: 10,000원을 3명이 나누면 3,334 / 3,333 / 3,333원)
            </p>
          </details>
          <details>
            <summary>일부 인원만 나눠 내는 지출도 되나요?</summary>
            <p>
              네. 택시·기념품처럼 일부만 해당되는 지출은 '정산 대상자'에서 그 사람들만 체크하면 그 인원끼리만
              나눠 부담합니다.
            </p>
          </details>
          <details>
            <summary>입력한 내용이 서버에 저장되나요?</summary>
            <p>
              아니요. 모든 계산은 브라우저 안에서만 하고, 내용은 이 기기의 localStorage에만 저장됩니다. 같은
              브라우저로 다시 열면 이어서 정리할 수 있어요.
            </p>
          </details>
          <details>
            <summary>계좌번호는 꼭 넣어야 하나요?</summary>
            <p>
              선택이에요. 비우면 송금 안내까지만 나가고, 넣으면 정산 메시지 마지막에 총무 계좌가 함께
              붙습니다.
            </p>
          </details>
        </div>
      </section>

      <div className="mobile-bar">
        <div>
          <span className="stat-label">총 지출</span>
          <strong>{won(settlement.total)}</strong>
        </div>
        <button
          type="button"
          className={`btn primary${copied ? ' done' : ''}`}
          onClick={copyMessage}
          disabled={!canCopy}
        >
          {copied ? '✓ 복사 완료' : '💬 카톡 복사'}
        </button>
      </div>

      <footer className="foot">
        <span>지출 내역은 이 브라우저(localStorage)에만 저장되고 서버로 보내지 않아요.</span>
        <span>모임·여행 정산기 · made for 임영규</span>
      </footer>

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
