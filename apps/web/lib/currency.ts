/**
 * Currency utilities for displaying currency symbols and formatting amounts
 */

export const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  CAD: '$',
  AUD: '$',
  JPY: '¥',
  CNY: '¥',
  INR: '₹',
  BRL: 'R$',
  MXN: '$',
  ZAR: 'R',
  SGD: '$',
  NZD: '$',
  CHF: 'Fr',
  SEK: 'kr',
  NOK: 'kr',
  DKK: 'kr',
};

/**
 * Get currency symbol for a currency code
 */
export function getCurrencySymbol(currencyCode: string): string {
  return CURRENCY_SYMBOLS[currencyCode.toUpperCase()] || currencyCode;
}

/**
 * Format an amount with currency symbol
 * @param amount Amount in cents
 * @param currency Currency code (e.g., 'USD')
 * @returns Formatted string like "$50.00"
 */
export function formatCurrency(amount: number, currency: string): string {
  const symbol = getCurrencySymbol(currency);
  const dollars = (amount / 100).toFixed(2);

  // For currencies that have symbol after amount
  if (['SEK', 'NOK', 'DKK'].includes(currency.toUpperCase())) {
    return `${dollars} ${symbol}`;
  }

  return `${symbol}${dollars}`;
}

/**
 * Format an amount with currency code
 * @param amount Amount in cents
 * @param currency Currency code
 * @returns Formatted string like "$50.00 USD"
 */
export function formatCurrencyWithCode(amount: number, currency: string): string {
  const formatted = formatCurrency(amount, currency);
  return `${formatted} ${currency.toUpperCase()}`;
}
