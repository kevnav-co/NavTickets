// Historial de stock de un repuesto (inventory_movements, migración 055): salidas a
// órdenes, ajustes y devoluciones. Lo escriben los triggers de la base; aquí solo se lee.
import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { History } from 'lucide-react';
import { useCollection } from '../../hooks/useCollection';
import type { InventoryMovement } from '../../types';
import { formatDelta, movementLabel } from '../../utils/inventoryStock';

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

const InventoryMovements: React.FC<{ itemId: string; unit: string }> = ({ itemId, unit }) => {
  const filters = useMemo(() => [{ column: 'inventory_item_id', operator: 'eq' as const, value: itemId }], [itemId]);
  const order = useMemo(() => ({ column: 'created_at', ascending: false }), []);
  const { data: movements, loading } = useCollection<InventoryMovement>('inventory_movements', {
    filters,
    orderBy: order,
    limit: 30,
  });

  return (
    <section className="bg-raised rounded-[2rem] shadow-sm border border-line-soft mt-6 overflow-hidden">
      <h2 className="px-6 pt-5 pb-3 text-xs font-black text-ink-faint uppercase tracking-wider flex items-center gap-2">
        <History size={14} aria-hidden /> Movimientos
      </h2>
      {loading && (movements ?? []).length === 0 ? (
        <p className="px-6 pb-5 text-sm text-ink-faint">Cargando…</p>
      ) : (movements ?? []).length === 0 ? (
        <p className="px-6 pb-5 text-sm text-ink-faint">
          Sin movimientos todavía. El stock baja solo al registrar este repuesto en una orden.
        </p>
      ) : (
        <ul className="divide-y divide-line-soft">
          {(movements ?? []).map(m => (
            <li key={m.id} className="px-6 py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-ink">
                  {movementLabel(m.reason)}
                  {m.orderNumber != null && (
                    m.orderId ? (
                      <Link to={`/orders/${m.orderId}`} className="ml-1 text-primary hover:underline">#{m.orderNumber}</Link>
                    ) : (
                      <span className="ml-1">#{m.orderNumber}</span>
                    )
                  )}
                </p>
                <p className="text-[11px] text-ink-faint tabular-nums">{fmtDate(m.createdAt)}</p>
              </div>
              <div className="text-right">
                <p className={`text-sm font-black tabular-nums ${m.quantityDelta < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {formatDelta(m.quantityDelta)}
                </p>
                <p className="text-[11px] text-ink-faint tabular-nums">Quedan {m.quantityAfter} {unit}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default InventoryMovements;
