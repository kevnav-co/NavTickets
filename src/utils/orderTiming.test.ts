import { describe, it, expect } from 'vitest';
import { OrderStatus, ServiceOrder } from '../types';
import {
  applyOrderEdit,
  calculateDuration,
  formatDuration,
  formatIsoToDateTime,
  formatTimeDiff,
  isoToDateTimeLocal,
  startConfirmationMessage,
} from './orderTiming';

describe('duración', () => {
  it('calcula la diferencia y nunca es negativa', () => {
    expect(calculateDuration('2026-12-01T10:00:00Z', '2026-12-01T11:30:05Z')).toBe(5405000);
    expect(calculateDuration('2026-12-01T11:00:00Z', '2026-12-01T10:00:00Z')).toBe(0);
    expect(calculateDuration(undefined, '2026-12-01T10:00:00Z')).toBe(0);
    expect(calculateDuration('no es fecha', '2026-12-01T10:00:00Z')).toBe(0);
  });

  it('formatea como cronómetro', () => {
    expect(formatDuration(5405000)).toBe('01:30:05');
    expect(formatDuration(0)).toBe('00:00:00');
    expect(formatDuration(-5)).toBe('00:00:00');
  });

  it('formatea diferencias en minutos', () => {
    expect(formatTimeDiff(-45)).toBe('45 min');
    expect(formatTimeDiff(120)).toBe('2h');
    expect(formatTimeDiff(90)).toBe('1h 30m');
  });
});

describe('fechas', () => {
  it('sin fecha o fecha inválida devuelve marcadores vacíos', () => {
    expect(formatIsoToDateTime(undefined)).toBe('--');
    expect(formatIsoToDateTime('x')).toBe('--');
    expect(isoToDateTimeLocal(null)).toBe('');
    expect(isoToDateTimeLocal('x')).toBe('');
  });

  it('datetime-local conserva la hora local', () => {
    const local = new Date(2026, 11, 5, 14, 7);
    expect(isoToDateTimeLocal(local.toISOString())).toBe('2026-12-05T14:07');
  });
});

describe('startConfirmationMessage', () => {
  const order = { scheduledDate: '2026-12-05', timeSlot: '10:00' };

  it('a tiempo, mensaje simple', () => {
    expect(startConfirmationMessage(order, new Date(2026, 11, 5, 10, 10))).toBe('¿Confirmas el inicio del servicio?');
  });

  it('avisa si se inicia antes o con retraso', () => {
    expect(startConfirmationMessage(order, new Date(2026, 11, 5, 9, 0))).toBe('Iniciando 1h antes. ¿Continuar?');
    expect(startConfirmationMessage(order, new Date(2026, 11, 5, 10, 40))).toBe('Iniciando con un retraso de 40 min. ¿Continuar?');
  });

  it('sin fecha programada, mensaje simple', () => {
    expect(startConfirmationMessage({ scheduledDate: '', timeSlot: 'mañana' })).toBe('¿Confirmas el inicio del servicio?');
  });
});

describe('applyOrderEdit', () => {
  const closed: Partial<ServiceOrder> = {
    status: OrderStatus.CLOSED,
    endTime: '2026-12-01T15:00:00Z',
    closingData: { approverName: 'Ana', tasksPerformed: ['a'] },
  };

  it('cambia rutas anidadas sin mutar el original', () => {
    const next = applyOrderEdit(closed, 'closingData.approverName', 'Luis');
    expect(next.closingData?.approverName).toBe('Luis');
    expect(next.closingData?.tasksPerformed).toEqual(['a']);
    expect(closed.closingData?.approverName).toBe('Ana');
  });

  it('recalcula el vencimiento de la garantía', () => {
    expect(applyOrderEdit(closed, 'warrantyPeriod', 30).warrantyExpiration).toBe('2026-12-31');
    expect(applyOrderEdit({ ...closed, warrantyPeriod: 10 }, 'endTime', '2026-12-20T09:00:00Z').warrantyExpiration).toBe('2026-12-30');
    expect(applyOrderEdit(closed, 'warrantyPeriod', undefined).warrantyExpiration).toBeNull();
  });

  it('no toca la garantía si la orden no está cerrada', () => {
    const open = { ...closed, status: OrderStatus.OPEN, warrantyExpiration: '2027-01-01' };
    expect(applyOrderEdit(open, 'warrantyPeriod', 30).warrantyExpiration).toBe('2027-01-01');
  });
});
