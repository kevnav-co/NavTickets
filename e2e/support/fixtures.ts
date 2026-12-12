/**
 * Datos fijos de las pruebas de extremo a extremo. Los identificadores son
 * constantes para poder abrir enlaces directos; la semilla (`seed.ts`) borra y
 * vuelve a crear todo en cada corrida.
 *
 * La contraseña no está aquí: `global-setup.ts` genera una al azar en cada
 * corrida y la deja en `process.env.E2E_PASSWORD` para los workers.
 */
export const EMAIL_DOMAIN = 'navas.com';

export const COMPANY = {
  id: 'e2e00000-0000-4000-8000-00000000c001',
  name: 'Mantenimientos E2E',
  slug: 'mantenimientos-e2e',
};

/** Otra empresa, para comprobar que una no ve los datos de la otra. */
export const OTHER_COMPANY = {
  id: 'e2e00000-0000-4000-8000-00000000c002',
  name: 'Empresa Ajena E2E',
  slug: 'empresa-ajena-e2e',
};

export const USERS = {
  admin: { id: 'e2e00000-0000-4000-8000-00000000a001', username: 'e2e_admin', name: 'Ana Admin E2E', role: 'admin' },
  technician: { id: 'e2e00000-0000-4000-8000-00000000a002', username: 'e2e_tecnico', name: 'Tomás Técnico E2E', role: 'technician' },
  otherAdmin: { id: 'e2e00000-0000-4000-8000-00000000a003', username: 'e2e_ajeno', name: 'Admin Ajeno E2E', role: 'admin' },
} as const;

export const CLIENT = { id: 'e2e00000-0000-4000-8000-00000000b001', name: 'Panadería La Espiga E2E' };
export const OTHER_CLIENT = { id: 'e2e00000-0000-4000-8000-00000000b002', name: 'Cliente Ajeno E2E' };

export const EQUIPMENT = { id: 'e2e00000-0000-4000-8000-00000000e001', name: 'Horno Rotativo E2E', serialNumber: 'HR-E2E-001' };

export const INVENTORY_ITEM = { id: 'e2e00000-0000-4000-8000-00000000f001', name: 'Rodamiento 6204 E2E', sku: 'ROD-6204-E2E' };

/** Orden pendiente asignada al técnico: la prueba de cierre la lleva hasta «Cerrado». */
export const ORDER_TO_CLOSE = {
  id: 'e2e00000-0000-4000-8000-00000000d001',
  number: 9001,
  name: 'Mantenimiento preventivo horno E2E',
  description: 'Revisión general del horno rotativo',
};

/** Segunda orden del técnico: la prueba sin conexión la cierra en campo y la sincroniza al volver la red. */
export const ORDER_OFFLINE = {
  id: 'e2e00000-0000-4000-8000-00000000d002',
  number: 9002,
  name: 'Correctivo horno sin cobertura E2E',
  description: 'Falla de encendido en el sótano de la planta',
};

export function password(): string {
  const value = process.env.E2E_PASSWORD;
  if (!value) throw new Error('Falta E2E_PASSWORD: la genera global-setup.ts.');
  return value;
}
