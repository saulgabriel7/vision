/**
 * Vision — MCP Server Monetary Formatting Helpers
 * Author: saulgabriel
 *
 * Keeps all persistence strictly in integer cents (int8) while exposing
 * human-readable pt-BR BRL strings alongside numeric values.
 */

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Converts an amount in BRL (reais) to integer cents using Math.round.
 */
export function brlToCents(amountBrl: number): number {
  if (!Number.isFinite(amountBrl)) {
    throw new Error('O valor monetário em reais deve ser um número finito.');
  }
  const cents = Math.round(amountBrl * 100);
  return cents === 0 ? 0 : cents;
}

/**
 * Converts integer cents into a BRL decimal number (2 decimal places).
 */
export function centsToBrl(cents: number): number {
  if (!Number.isFinite(cents)) {
    throw new Error('O valor monetário em centavos deve ser um número finito.');
  }
  const safeCents = Math.round(cents);
  return safeCents === 0 ? 0 : Number((safeCents / 100).toFixed(2));
}

/**
 * Formats integer cents as pt-BR currency string (e.g. 45050 -> "R$ 450,50").
 */
export function formatBrl(cents: number): string {
  if (!Number.isFinite(cents)) {
    return brlFormatter.format(0);
  }
  const safeCents = Math.round(cents);
  return brlFormatter.format((safeCents === 0 ? 0 : safeCents) / 100);
}
