import { describe, it, expect } from 'vitest';
import { equipmentStatusStyle, nextMaintenance, nextSerialNumber } from './equipmentForm';
import { appendDictation } from '../hooks/useSpeechDictation';

describe('nextSerialNumber', () => {
  it('empieza en SN-0001 y llena el primer hueco', () => {
    expect(nextSerialNumber([])).toBe('SN-0001');
    expect(nextSerialNumber([{ serialNumber: 'SN-0001' }, { serialNumber: 'SN-0003' }])).toBe('SN-0002');
    expect(nextSerialNumber([{ serialNumber: 'ABC-1' }, { serialNumber: 'X2' }, { serialNumber: '' }])).toBe('SN-0003');
  });
});

describe('nextMaintenance', () => {
  const today = new Date(2026, 11, 10, 15, 0);

  it('suma la frecuencia en meses y cuenta los días que faltan', () => {
    expect(nextMaintenance('2026-10-10', 3, today)).toMatchObject({ days: 31 });
    expect(nextMaintenance('2026-09-10', 3, today)).toMatchObject({ days: 0 });
    expect(nextMaintenance('2026-01-10', 6, today)?.days).toBeLessThan(0);
  });

  it('sin fecha o frecuencia no sugiere nada', () => {
    expect(nextMaintenance(undefined, 3, today)).toBeNull();
    expect(nextMaintenance('2026-10-10', 0, today)).toBeNull();
    expect(nextMaintenance('no es fecha', 3, today)).toBeNull();
  });
});

describe('equipmentStatusStyle', () => {
  it('sin estado usa el estilo de inactiva', () => {
    expect(equipmentStatusStyle(undefined)).toEqual(equipmentStatusStyle('Inactiva'));
    expect(equipmentStatusStyle('Activa').dot).toBe('bg-green-500');
  });
});

describe('appendDictation', () => {
  it('separa con un espacio solo cuando hace falta', () => {
    expect(appendDictation('', 'hola')).toBe('hola');
    expect(appendDictation(undefined, 'hola')).toBe('hola');
    expect(appendDictation('falla', 'en motor')).toBe('falla en motor');
    expect(appendDictation('falla ', 'en motor')).toBe('falla en motor');
  });
});
