/** 1234567 -> "1,234,567" */
export function formatNumber(value: number): string {
  const n = Math.round(Number.isFinite(value) ? value : 0)
  return n.toLocaleString('ko-KR')
}

/** 1234567 -> "1,234,567원" */
export function won(value: number): string {
  return `${formatNumber(value)}원`
}

/** "+241,500원" / "-184,000원" / "0원" */
export function signedWon(value: number): string {
  if (value > 0) return `+${won(value)}`
  if (value < 0) return `-${won(-value)}`
  return '0원'
}

/** 입력 문자열에서 숫자만 뽑는다 */
export function digitsOnly(value: string): string {
  return value.replace(/[^\d]/g, '')
}

/** "12,000" 처럼 입력 중에도 보기 좋게 */
export function formatAmountInput(value: string): string {
  const digits = digitsOnly(value).replace(/^0+(?=\d)/, '')
  if (!digits) return ''
  return formatNumber(Number(digits))
}

/** "4명, 지수, 민수" 같은 입력을 이름 배열로 */
export function parseNames(raw: string): string[] {
  return raw
    .split(/[,\n、/]+/)
    .map((name) => name.trim())
    .filter(Boolean)
}

/** 클립보드 복사: 실패하면 예전 방식으로 한 번 더 시도한다. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* 아래 fallback */
  }
  try {
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.position = 'fixed'
    area.style.opacity = '0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(area)
    return ok
  } catch {
    return false
  }
}
