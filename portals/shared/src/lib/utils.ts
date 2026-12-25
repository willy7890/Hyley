export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(' ')
}
export function formatDate(value?: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

/**
 * Centralized currency formatting. Hyley operates in Tanzanian Shillings:
 * amounts render as e.g. `TZS 200,000` (no USD conversion anywhere).
 * Non-TZS currencies (legacy records) fall back to Intl formatting.
 */
export function formatMoney(amount: number | string | null | undefined, currency = 'TZS'): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount
  const value = Number.isFinite(n as number) ? (n as number) : 0
  if ((currency || 'TZS').toUpperCase() !== 'TZS') {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value)
  }
  const decimals = Number.isInteger(value) ? 0 : 2
  return `TZS ${value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
}

/** Subscription prices: `TZS 200,000` per month, or "Custom Pricing" for Enterprise. */
export function formatPlanPrice(plan: { price_monthly?: number | string | null; price_monthly_custom?: boolean; currency?: string }): string {
  if (plan?.price_monthly_custom || plan?.price_monthly === null || plan?.price_monthly === undefined) return 'Custom Pricing'
  const n = Number(plan.price_monthly)
  if (!Number.isFinite(n) || n < 0) return 'Custom Pricing'
  return `${formatMoney(n, plan.currency || 'TZS')}/month`
}
