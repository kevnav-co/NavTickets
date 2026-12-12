// Stock de repuestos (migración 055): el stock baja al registrar un repuesto en una
// orden, sube al quitarlo y cada cambio queda en inventory_movements.

export type MovementReason = 'order_line_added' | 'order_line_changed' | 'order_line_removed';

/**
 * Cuánto quedará en bodega si la orden pasa de `currentInOrder` a `newQty`. El stock
 * que se ve ya descuenta lo que la orden tenía registrado.
 */
export function stockAfterChange(stock: number, currentInOrder: number, newQty: number): number {
  return (Number(stock) || 0) + (Number(currentInOrder) || 0) - (Number(newQty) || 0);
}

export type StockLevel = 'ok' | 'low' | 'negative';

/** Nivel del stock frente al mínimo del repuesto (umbral 0 = sin mínimo). */
export function stockLevel(quantity: number, threshold: number): StockLevel {
  if (quantity < 0) return 'negative';
  if (threshold > 0 && quantity <= threshold) return 'low';
  return 'ok';
}

const REASON_LABEL: Record<MovementReason, string> = {
  order_line_added: 'Salida a orden',
  order_line_changed: 'Ajuste en orden',
  order_line_removed: 'Devolución de orden',
};

export function movementLabel(reason: string): string {
  return REASON_LABEL[reason as MovementReason] ?? reason;
}

/** "−2" / "+1": cantidades sin ceros sobrantes y con signo. */
export function formatDelta(delta: number): string {
  const n = Number(delta) || 0;
  const abs = Number(Math.abs(n).toFixed(3)).toString();
  return n < 0 ? `−${abs}` : `+${abs}`;
}
