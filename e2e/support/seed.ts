import type { SupabaseClient } from '@supabase/supabase-js';
import {
  CLIENT, COMPANY, EMAIL_DOMAIN, EQUIPMENT, INVENTORY_ITEM, ORDER_OFFLINE, ORDER_TO_CLOSE, OTHER_CLIENT, OTHER_COMPANY, USERS,
} from './fixtures';

const emailOf = (username: string) => `${username}@${EMAIL_DOMAIN}`;

function must<T>(result: { data: T; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Semilla E2E: ${what}: ${result.error.message}`);
  return result.data;
}

/** Fecha local AAAA-MM-DD (la del calendario de la orden). */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Borra lo que dejó una corrida anterior: las dos empresas (en cascada), su inventario y sus cuentas de Auth. */
async function reset(db: SupabaseClient): Promise<void> {
  // Mismo orden que `admin_delete_company_rows` (migración 054): primero las órdenes,
  // porque al caer sus líneas de repuestos el trigger de la 055 anota la devolución
  // con la empresa, que todavía debe existir; luego el inventario y la empresa.
  const companyIds = [COMPANY.id, OTHER_COMPANY.id];
  must(await db.from('orders').delete().in('company_id', companyIds), 'borrar órdenes');
  must(await db.from('inventory_items').delete().in('company_id', companyIds), 'borrar inventario');
  must(await db.from('companies').delete().in('id', companyIds), 'borrar empresas');

  const emails = new Set(Object.values(USERS).map((u) => emailOf(u.username)));
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw new Error(`Semilla E2E: listar cuentas: ${error.message}`);
  for (const user of data.users) {
    if (user.email && emails.has(user.email)) {
      const { error: deleteError } = await db.auth.admin.deleteUser(user.id);
      if (deleteError) throw new Error(`Semilla E2E: borrar ${user.email}: ${deleteError.message}`);
    }
  }
}

export async function seed(db: SupabaseClient, password: string): Promise<void> {
  await reset(db);

  must(await db.from('companies').insert([
    {
      id: COMPANY.id, name: COMPANY.name, slug: COMPANY.slug, status: 'active',
      features: { maps: true, equipmentManagement: true, accounting: false, aiAssistant: false },
    },
    { id: OTHER_COMPANY.id, name: OTHER_COMPANY.name, slug: OTHER_COMPANY.slug, status: 'active', features: {} },
  ]), 'crear empresas');

  for (const user of Object.values(USERS)) {
    const { data, error } = await db.auth.admin.createUser({
      email: emailOf(user.username), password, email_confirm: true,
    });
    if (error || !data.user) throw new Error(`Semilla E2E: crear cuenta ${user.username}: ${error?.message}`);
    must(await db.from('users').insert({
      id: user.id,
      company_id: user === USERS.otherAdmin ? OTHER_COMPANY.id : COMPANY.id,
      name: user.name,
      username: user.username,
      role: user.role,
      supabase_auth_id: data.user.id,
      must_reset_password: false,
    }), `crear usuario ${user.username}`);
  }

  must(await db.from('clients').insert([
    { id: CLIENT.id, company_id: COMPANY.id, name: CLIENT.name, address: 'Calle 10 # 5-20', city: 'Barranquilla', latitude: 10.98, longitude: -74.8 },
    { id: OTHER_CLIENT.id, company_id: OTHER_COMPANY.id, name: OTHER_CLIENT.name, address: 'Carrera 1 # 1-1', city: 'Cali' },
  ]), 'crear clientes');

  must(await db.from('equipment').insert({
    id: EQUIPMENT.id, company_id: COMPANY.id, client_id: CLIENT.id, name: EQUIPMENT.name,
    serial_number: EQUIPMENT.serialNumber, brand: 'Zucchelli', status: 'Activa', voltage: '220V',
    gas_type: 'Natural', maintenance_frequency: 6,
  }), 'crear máquina');

  must(await db.from('inventory_items').insert({
    id: INVENTORY_ITEM.id, company_id: COMPANY.id, sku: INVENTORY_ITEM.sku, name: INVENTORY_ITEM.name,
    unit: 'und', quantity: 10, unit_cost: 18000, low_stock_threshold: 2,
  }), 'crear repuesto');

  must(await db.from('orders').insert({
    id: ORDER_TO_CLOSE.id, company_id: COMPANY.id, order_number: ORDER_TO_CLOSE.number,
    name: ORDER_TO_CLOSE.name, description: ORDER_TO_CLOSE.description,
    client_id: CLIENT.id, client_name: CLIENT.name, technician_id: USERS.technician.id,
    equipment_ids: [EQUIPMENT.id], scheduled_date: today(), time_slot: '08:00',
    status: 'Pendiente', order_type: 'Preventivo', priority: 'Media',
  }), 'crear orden');

  must(await db.from('orders').insert({
    id: ORDER_OFFLINE.id, company_id: COMPANY.id, order_number: ORDER_OFFLINE.number,
    name: ORDER_OFFLINE.name, description: ORDER_OFFLINE.description,
    client_id: CLIENT.id, client_name: CLIENT.name, technician_id: USERS.technician.id,
    equipment_ids: [EQUIPMENT.id], scheduled_date: today(), time_slot: '10:00',
    status: 'Pendiente', order_type: 'Correctivo', priority: 'Alta',
  }), 'crear orden sin conexión');
}
