import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { ServiceOrder, Client, Equipment, User, OrderStatus } from '../../types';
import DeleteConfirmationModal from '../shared/DeleteConfirmationModal';
import PERMISSIONS, { hasPermission } from '../../permissions';
import { useValidatedActions } from '../../hooks/useValidatedActions';
import { ServiceOrderSchema } from '../../schemas/order.schema';
import { applyOrderEdit } from '../../utils/orderTiming';
import { warrantyReopenUpdate } from '../../utils/warranty';
import { confirmDialog } from '../../utils/dialog';
import { notify } from '../../utils/notify';
import SummaryActionsPanel from './summary/SummaryActionsPanel';
import SummaryTimingCard from './summary/SummaryTimingCard';
import ExecutionRecordCard from './summary/ExecutionRecordCard';
import WarrantyJobCard from './summary/WarrantyJobCard';
import DangerZone from './summary/DangerZone';

interface OrderSummaryViewProps {
  order: ServiceOrder;
  client?: Client;
  technician?: User;
  selectedEquips: Equipment[];
  users: User[];
  currentUser: User | null;
  generatePDF: (action: 'download' | 'share' | 'view') => Promise<void>;
  isGeneratingPdf: boolean;
  isDeleting: boolean;
  pdfProgress: number;
  handleDeleteOrderAndImages: () => Promise<void>;
  onSelectImage: (url: string) => void;
  onUpdateOrder: (updatedData: Partial<ServiceOrder>) => Promise<void>;
  onUpload: (files: File[], fieldName: keyof ServiceOrder, isArray?: boolean) => Promise<void>;
  onRemove: (indexOrUrl: number | string, fieldName: keyof ServiceOrder, isArray?: boolean) => Promise<void>;
  isUploading: boolean;
  fileError: string | null;
  getWarrantyInfo: (order: Partial<ServiceOrder>) => { expired: boolean; text: string } | null;
}

/** Orden cerrada: acta, cronometría, garantías, edición posterior y reapertura por garantía. */
const OrderSummaryView: React.FC<OrderSummaryViewProps> = ({
  order, client, technician, selectedEquips, users, currentUser,
  generatePDF, isGeneratingPdf, isDeleting, pdfProgress, handleDeleteOrderAndImages, onSelectImage,
  onUpdateOrder, onUpload, onRemove, isUploading, getWarrantyInfo
}) => {
  const navigate = useNavigate();
  const { updateValidated } = useValidatedActions();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isReopening, setIsReopening] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editableOrder, setEditableOrder] = useState<Partial<ServiceOrder>>(order);

  // Las evidencias se suben y se quitan al momento: la copia editable las toma de la orden.
  useEffect(() => {
    setEditableOrder(current => ({
      ...current,
      initialEvidence: order.initialEvidence,
      finalEvidence: order.finalEvidence,
    }));
  }, [order]);

  const canEdit = hasPermission(currentUser?.role, PERMISSIONS.UPDATE_CLOSED_ORDER);
  const canDelete = hasPermission(currentUser?.role, PERMISSIONS.DELETE_ORDER);

  const warrantyInfo = useMemo(
    () => getWarrantyInfo(isEditMode ? editableOrder : order),
    [isEditMode, editableOrder, order, getWarrantyInfo],
  );

  const canReopenForWarranty = order.status === OrderStatus.CLOSED &&
    !!warrantyInfo && !warrantyInfo.expired &&
    hasPermission(currentUser?.role, PERMISSIONS.REOPEN_WARRANTY_ORDER);

  const handleChange = (field: string, value: unknown) =>
    setEditableOrder(prev => applyOrderEdit(prev, field, value));

  const handleSaveChanges = async () => {
    // Las evidencias ya se guardaron al subirlas o quitarlas.
    const { initialEvidence: _initial, finalEvidence: _final, ...rest } = editableOrder;
    await onUpdateOrder({
      ...rest,
      closingData: { ...(order.closingData || {}), ...(editableOrder.closingData || {}) },
    });
    setIsEditMode(false);
  };

  const handleCancelEdit = () => {
    setEditableOrder(order);
    setIsEditMode(false);
  };

  const handleReopen = async () => {
    if (!canReopenForWarranty) return;
    const confirmed = await confirmDialog({
      title: 'Reabrir por garantía',
      message: 'Esta acción reabrirá la orden y creará un nuevo trabajo de garantía. ¿Estás seguro?',
      confirmLabel: 'Confirmar y reabrir',
    });
    if (!confirmed) return;

    setIsReopening(true);
    try {
      await updateValidated('orders', order.id, warrantyReopenUpdate(order), ServiceOrderSchema);
      [`tasks-${order.id}`, `addObs-${order.id}`, `clientSig-${order.id}`, `warrantyEv-${order.id}`]
        .forEach(key => window.localStorage.removeItem(key));
      navigate(`/orders/${order.id}`, { state: { fromWarrantyReopen: true }, replace: true });
    } catch (error) {
      console.error('Error al reabrir la orden por garantía:', error);
      notify.error('No se pudo reabrir la orden por garantía.');
      setIsReopening(false);
    }
  };

  const closedWarrantyJobs = (order.warrantyJobs || []).filter(job => job.endTime);

  return (
    <>
      <div className="bg-sunken/50 min-h-screen pb-32 relative">
        <header className="px-5 py-4 flex items-center justify-between sticky top-0 bg-raised border-b border-line-soft z-40 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="bg-green-100 p-2.5 rounded-2xl text-green-600 shadow-sm"><CheckCircle2 size={22} /></div>
            <div>
              <h1 className="text-xs font-black text-ink uppercase tracking-tight leading-none">Orden Certificada</h1>
              <p className="text-[10px] text-ink-faint font-bold uppercase tracking-widest mt-0.5">#{order.orderNumber} • Finalizada</p>
            </div>
          </div>
        </header>

        <div className="p-4 space-y-6 max-w-2xl mx-auto w-full animate-in fade-in duration-500">
          <SummaryActionsPanel
            generatePDF={generatePDF}
            isGeneratingPdf={isGeneratingPdf}
            pdfProgress={pdfProgress}
            isDeleting={isDeleting}
            isUploading={isUploading}
            canEdit={canEdit}
            isEditMode={isEditMode}
            onStartEdit={() => setIsEditMode(true)}
            onSave={handleSaveChanges}
            onCancelEdit={handleCancelEdit}
          />

          <SummaryTimingCard
            order={order}
            editableOrder={editableOrder}
            isEditMode={isEditMode}
            warrantyInfo={warrantyInfo}
            onChange={handleChange}
            canReopen={canReopenForWarranty}
            isReopening={isReopening}
            isDeleting={isDeleting}
            onReopen={handleReopen}
          />

          <ExecutionRecordCard
            order={order}
            editableOrder={editableOrder}
            isEditMode={isEditMode}
            client={client}
            technician={technician}
            selectedEquips={selectedEquips}
            isUploading={isUploading}
            onChange={handleChange}
            onSelectImage={onSelectImage}
            onUpload={(files, field) => onUpload(files, field, true)}
            onRemove={(index, field) => onRemove(index, field, true)}
          />

          {closedWarrantyJobs.map((job, index) => (
            <WarrantyJobCard key={index} job={job} index={index} users={users} onSelectImage={onSelectImage} />
          ))}

          {canDelete && !isEditMode && <DangerZone isDeleting={isDeleting} onDelete={() => setShowDeleteModal(true)} />}
        </div>
      </div>

      {showDeleteModal && (
        <DeleteConfirmationModal
          title="Confirmar Eliminación"
          message="¿Estás seguro de que quieres eliminar esta orden? Esta acción no se puede deshacer."
          isDeleting={isDeleting}
          onConfirm={handleDeleteOrderAndImages}
          onCancel={() => setShowDeleteModal(false)}
        />
      )}
    </>
  );
};

export default OrderSummaryView;
