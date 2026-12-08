import { describe, it, expect } from 'vitest';
import { formatDelta, movementLabel, stockAfterChange, stockLevel } from './inventoryStock';

describe('stockAfterChange', () => {
  it('suma lo que la orden ya tenía antes de restar la nueva cantidad', () => {
    expect(stockAfterChange(7, 3, 5)).toBe(5);   // tenía 3, pasa a 5: baja 2 más
    expect(stockAfterChange(7, 3, 0)).toBe(10);  // quitar el repuesto lo devuelve
    expect(stockAfterChange(2, 0, 4)).toBe(-2);  // pedir más de lo que hay
  });
});

describe('stockLevel', () => {
  it('distingue negativo, bajo el mínimo y normal', () => {
    expect(stockLevel(-1, 4)).toBe('negative');
    expect(stockLevel(4, 4)).toBe('low');
    expect(stockLevel(5, 4)).toBe('ok');
    expect(stockLevel(0, 0)).toBe('ok'); // sin mínimo definido
  });
});

describe('textos del historial', () => {
  it('traduce el motivo y formatea la cantidad con signo', () => {
    expect(movementLabel('order_line_added')).toBe('Salida a orden');
    expect(movementLabel('order_line_removed')).toBe('Devolución de orden');
    expect(movementLabel('otro')).toBe('otro');
    expect(formatDelta(-2)).toBe('−2');
    expect(formatDelta(1.5)).toBe('+1.5');
    expect(formatDelta(0.1 + 0.2)).toBe('+0.3');
  });
});
