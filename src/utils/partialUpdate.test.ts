import { describe, it, expect } from 'vitest';
import { parsePartialUpdate } from './partialUpdate';
import { ServiceOrderSchema } from '../schemas/order.schema';
import { TaskSchema } from '../schemas/task.schema';
import { EquipmentSchema } from '../schemas/equipment.schema';
import { UserSchema } from '../schemas/user.schema';
import { OrderStatus } from '../types';

describe('parsePartialUpdate', () => {
  it('iniciar una orden envía solo el estado y la hora (no borra las máquinas)', () => {
    const result = parsePartialUpdate(ServiceOrderSchema, {
      status: OrderStatus.OPEN,
      startTime: '2026-12-11T13:00:00.000Z',
    });
    expect(result).toEqual({
      success: true,
      data: { status: OrderStatus.OPEN, startTime: '2026-12-11T13:00:00.000Z' },
    });
  });

  it('subir una foto no devuelve la orden a «Pendiente»', () => {
    const result = parsePartialUpdate(ServiceOrderSchema, { initialEvidence: ['https://x/foto.png'] });
    expect(result.success && result.data).toEqual({ initialEvidence: ['https://x/foto.png'] });
    expect(result.success && 'status' in result.data).toBe(false);
  });

  it('marcar una tarea como hecha no le quita la marca de importante', () => {
    const result = parsePartialUpdate(TaskSchema, { completed: true });
    expect(result.success && result.data).toEqual({ completed: true });
  });

  it('cambiar el estado de una máquina no la desvincula del cliente', () => {
    const result = parsePartialUpdate(EquipmentSchema, { status: 'En Mantenimiento' });
    expect(result.success && result.data).toEqual({ status: 'En Mantenimiento' });
  });

  it('editar el nombre de un usuario no borra su correo', () => {
    const result = parsePartialUpdate(UserSchema, { name: 'Nuevo nombre' });
    expect(result.success && result.data).toEqual({ name: 'Nuevo nombre' });
  });

  it('sigue validando los campos que llegan', () => {
    const result = parsePartialUpdate(ServiceOrderSchema, { status: 'Inventado' as never });
    expect(result.success).toBe(false);
  });

  it('quita las claves que el esquema no conoce', () => {
    const result = parsePartialUpdate(TaskSchema, { completed: false, campoRaro: 1 } as never);
    expect(result.success && result.data).toEqual({ completed: false });
  });

  it('conserva los valores que llegan aunque coincidan con el valor por defecto', () => {
    const result = parsePartialUpdate(ServiceOrderSchema, { equipmentIds: [] });
    expect(result.success && result.data).toEqual({ equipmentIds: [] });
  });
});
