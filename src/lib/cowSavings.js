/**
 * Cow savings balances are maintained by the office and can be adjusted
 * without a matching payment record (cash paid in at a branch). This returns
 * the portion of an account balance that has no payment record behind it, so
 * history totals can be shown in line with the balance the member sees.
 */
export function cowBroughtForward(balance, paidCowSavingsTotal) {
  const gap = Math.round(((balance || 0) - (paidCowSavingsTotal || 0)) * 100) / 100;
  return gap > 0.5 ? gap : 0;
}