import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ServiceOrder, Client, User, Equipment, OrderStatus, Seguimiento } from '../../types';
import { ChevronLeft, Loader2, PenLine, History } from 'lucide-react';
import OrderPendingView from './OrderPendingView';
import OrderInProgressView from './OrderInProgressView';
import OrderSummaryView from './OrderSummaryView';
import { getUserPermissions } from '../../permissions';
import { useValidatedActions } from '../../hooks/useValidatedActions';
import { ServiceOrderSchema } from '../../schemas/order.schema';
import { useOrderClosingDraft } from '../../hooks/useOrderClosingDraft';
import { useWarrantyEvidence } from '../../hooks/useWarrantyEvidence';
import SeguimientoTimeline from './SeguimientoTimeline';
import { notify } from '../../utils/notify';
import { confirmDialog, promptDialog } from '../../utils/dialog';
import { startConfirmationMessage } from '../../utils/orderTiming';

interface Props {
  order: ServiceOrder;
  client?: Client;
  technician?: User;
  equipmentList: Equipment[];
  users: User[];
  onStartOrder: () => void;
  onCompleteOrder: (updatedOrder: Partial<ServiceOrder>) => Promise<void>;
  seguimientos: Seguimiento[];
  onAddEquipment?: () => void;
  onRemoveEquipment: (equipmentId: string) => void;
  onAddClient?: () => void;
  onAddTechnician: () => void;
  onUpdateOrder: (order: Partial<ServiceOrder>) => Promise<void>;
  handleDeleteOrderAndImages: () => Promise<void>;
  generatePDF: (action: 'download' | 'share' | 'view') => Promise<void>;
  isGeneratingPdf: boolean;
  isDeleting: boolean;
  pdfProgress: number;
  currentUser: User | null;
  onSelectImage: (url: string) => void;
  onUpload: (files: File[], fieldName: keyof ServiceOrder, isArray?: boolean) => Promise<void>;
  onRemove: (indexOrUrl: number | string, fieldName: keyof ServiceOrder, isArray?: boolean) => Promise<void>;
  isUploading: boolean;
  fileError: string | null;
  getFileUrl: (file: string | Blob) => string;
  getWarrantyInfo: (order: Partial<ServiceOrder>) => { expired: boolean; text: string } | null;
}

const OrderDetail: React.FC<Props> = ({
  order, client, technician, equipmentList, users, onStartOrder, onCompleteOrder,
  seguimientos,
  onAddEquipment, onRemoveEquipment, onAddClient, onAddTechnician, onUpdateOrder,
  handleDeleteOrderAndImages,
  generatePDF, isGeneratingPdf, isDeleting, pdfProgress, currentUser,
  onSelectImage,
  onUpload: genericUpload,
  onRemove: genericRemove,
  isUploading,
  fileError,
  getFileUrl,
  getWarrantyInfo
}) => {
  const navigate = useNavigate();
  const { updateValidated } = useValidatedActions();
  const draft = useOrderClosingDraft(order, technician, onUpdateOrder);
  const {
    currentJob, tasks, approverName, approverId, techSignature, setTechSignature,
    clientSignature, setClientSignature, additionalObservations, setAdditionalObservations,
    currentWarrantyEvidence, saveDraft, clearDraft,
  } = draft;
  const { isWarrantyUploading, uploadWarrantyImages, removeWarrantyImage } =
    useWarrantyEvidence(order, onUpdateOrder, draft.setCurrentWarrantyEvidence);

  // Las fotos del trabajo de garantía van a su propio arreglo; el resto, a los campos de la orden.
  const masterUploadHandler = async (files: File[], fieldName: keyof ServiceOrder | 'warrantyJobs', isArray?: boolean) => {
    if (fieldName === 'warrantyJobs') await uploadWarrantyImages(files);
    else await genericUpload(files, fieldName, isArray);
  };

  const masterRemoveHandler = async (indexOrUrl: number | string, fieldName: keyof ServiceOrder | 'warrantyJobs', isArray?: boolean) => {
    if (fieldName === 'warrantyJobs') await removeWarrantyImage(indexOrUrl);
    else await genericRemove(indexOrUrl, fieldName, isArray);
  };

  const permissions = useMemo(() => getUserPermissions(currentUser), [currentUser]);

  const handleEditServiceName = async () => {
    if (currentUser?.role !== 'admin') return;
    const newServiceName = await promptDialog({ title: 'Editar concepto de servicio', label: 'Concepto', initialValue: order.serviceName, maxLength: 200 });
    if (newServiceName && newServiceName.trim() !== '' && newServiceName !== order.serviceName) {
      try {
        await onUpdateOrder({
          serviceName: newServiceName.trim(),
          updatedAt: new Date().toISOString(),
          lastUpdatedBy: currentUser.id,
        });
      } catch (error) {
        console.error('Error updating service name:', error);
        notify.error('No se pudo actualizar el concepto del servicio.');
      }
    }
  };

  const handleInitiateStart = async () => {
    if (await confirmDialog({ title: 'Iniciar servicio', message: startConfirmationMessage(order), confirmLabel: 'Iniciar' })) {
      onStartOrder();
    }
  };

  const handleRestartOrder = async () => {
    if (await confirmDialog({ title: 'Reiniciar contador', message: '¿Reiniciar el contador de la orden? La hora de inicio se actualizará.', confirmLabel: 'Reiniciar' })) {
      await onUpdateOrder({ startTime: new Date().toISOString() });
    }
  };

  const handleUnlink = async (type: 'client' | 'technician') => {
    const message = type === 'client' ? '¿Desvincular cliente?' : '¿Desvincular técnico?';
    if (await confirmDialog({ title: 'Desvincular', message, confirmLabel: 'Desvincular' })) {
      await onUpdateOrder(type === 'client' ? { clientId: undefined } : { technicianId: '' });
    }
  };

  const handleCompleteOrderWrapper = async () => {
    await onCompleteOrder({
      endTime: new Date().toISOString(),
      status: OrderStatus.CLOSED,
      closingData: {
        ...order.closingData,
        tasksPerformed: tasks,
        approverName,
        approverId,
        technicianSignature: techSignature || null,
        clientSignature: clientSignature || null,
        additionalComments: additionalObservations,
        evidenceImages: order.finalEvidence || [],
      },
    });
    clearDraft();
  };

  const handleCloseWarrantyJob = async () => {
    if (!currentUser || !order.warrantyJobs || order.warrantyJobs.length === 0) return;
    const currentJobIndex = order.warrantyJobs.length - 1;
    const updatedJobs = [...order.warrantyJobs];
    updatedJobs[currentJobIndex] = {
      ...updatedJobs[currentJobIndex],
      endTime: new Date().toISOString(),
      tasksPerformed: tasks,
      additionalComments: additionalObservations,
      evidenceImages: currentWarrantyEvidence.filter(e => typeof e === 'string') as string[],
      technicianSignature: techSignature || null,
      clientSignature: clientSignature || null
    };
    await updateValidated('orders', order.id, {
      status: OrderStatus.CLOSED,
      isUnderWarrantyReview: false,
      warrantyJobs: updatedJobs,
      warrantyStartTime: null,
      warrantyEndTime: null
    }, ServiceOrderSchema);
    clearDraft();
    navigate(`/orders/${order.id}`);
  };

  const renderContent = () => {
    if (!order || !currentUser) return <div className="flex justify-center items-center h-screen"><Loader2 className="animate-spin" /></div>;

    const warrantyTechnicianId = currentJob?.technicianId;
    const viewTechnician = warrantyTechnicianId ? users.find(u => u.id === warrantyTechnicianId) : technician;
    const totalUploading = isUploading || isWarrantyUploading;

    switch (order.status) {
      case OrderStatus.PENDING:
        return (
          <OrderPendingView
            order={order} client={client} technician={technician} selectedEquips={equipmentList}
            currentUser={currentUser}
            onStartOrder={handleInitiateStart} onAddEquipment={onAddEquipment!} onRemoveEquipment={onRemoveEquipment}
            onAddClient={onAddClient!} onUnlinkClient={() => handleUnlink('client')}
            onAddTechnician={onAddTechnician} onUnlinkTechnician={() => handleUnlink('technician')}
            onUpdateDescription={(d) => onUpdateOrder({ description: d })}
            initialPhotos={order.initialPhotos || []}
            onUpload={(file, type) => masterUploadHandler([file], type as keyof ServiceOrder, true)}
            onRemove={(index, type) => masterRemoveHandler(index, type as keyof ServiceOrder, true)}
            onSelectImage={onSelectImage} getEvidenceUrl={getFileUrl}
            isUploading={totalUploading} isDeleting={isDeleting} onDestroyOrder={handleDeleteOrderAndImages}
            canUpdate={permissions.canUpdate} canDelete={permissions.canDelete} canAssign={permissions.canAssign}
            canStart={permissions.canStart} canReschedule={permissions.canReschedule}
            canUploadInitialEvidence={permissions.canUploadInitialEvidence}
          />
        );
      case OrderStatus.OPEN:
        return (
           <OrderInProgressView
            order={order}
            client={client}
            technician={viewTechnician}
            equipmentList={equipmentList}
            isDeleting={isDeleting}
            isUploading={totalUploading}
            onAddClient={onAddClient!}
            onUnlinkClient={() => handleUnlink('client')}
            onAddEquipment={onAddEquipment!}
            onRemoveEquipment={onRemoveEquipment}
            onAddTechnician={onAddTechnician}
            onUnlinkTechnician={() => handleUnlink('technician')}
            tasks={tasks}
            newTask={draft.newTask}
            setNewTask={draft.setNewTask}
            addTask={draft.addTask}
            removeTask={draft.removeTask}
            editingTask={draft.editingTask}
            onEditTask={(index: number) => draft.setEditingTask({ index, text: tasks[index] })}
            onUpdateTask={draft.updateTask}
            onCancelEdit={() => draft.setEditingTask(null)}
            setEditingTask={draft.setEditingTask}
            techSignature={techSignature}
            setTechSignature={(sig) => { setTechSignature(sig); saveDraft({ techSig: sig }); }}
            clientSignature={clientSignature}
            setClientSignature={(sig) => { setClientSignature(sig); saveDraft({ clientSig: sig }); }}
            onSelectImage={onSelectImage}
            getEvidenceUrl={getFileUrl}
            additionalObservations={additionalObservations}
            setAdditionalObservations={(obs) => { setAdditionalObservations(obs); saveDraft({ observations: obs }); }}
            onSaveDraft={() => saveDraft({ observations: additionalObservations, tasks: tasks })}
            onDestroyOrder={handleDeleteOrderAndImages}
            onRestartOrder={handleRestartOrder}
            canUpdate={permissions.canUpdate}
            canDelete={permissions.canDelete}
            canRestart={permissions.canRestart}
            canAssign={permissions.canAssign}
            isUnderWarrantyReview={order.isUnderWarrantyReview || false}
            approverName={approverName}
            setApproverName={draft.setApproverName}
            approverId={approverId}
            setApproverId={draft.setApproverId}
            initialPhotos={order.initialPhotos || []}
            currentWarrantyEvidence={currentWarrantyEvidence}
            onUpload={masterUploadHandler}
            onRemove={masterRemoveHandler}
            onCloseOrder={handleCompleteOrderWrapper}
            onCloseWarrantyJob={handleCloseWarrantyJob}
            canUploadInitialEvidence={permissions.canUploadInitialEvidence}
            canUploadFinalEvidence={permissions.canUploadFinalEvidence}
          />
        );
      case OrderStatus.CLOSED:
         return (
          <OrderSummaryView
            order={order} client={client} technician={technician} selectedEquips={equipmentList} users={users}
            currentUser={currentUser} generatePDF={generatePDF} isGeneratingPdf={isGeneratingPdf} isDeleting={isDeleting}
            pdfProgress={pdfProgress} handleDeleteOrderAndImages={handleDeleteOrderAndImages}
            onSelectImage={onSelectImage} onUpdateOrder={onUpdateOrder}
            onUpload={(files, type) => masterUploadHandler(files, type, true)}
            onRemove={(index, type) => masterRemoveHandler(index, type, true)}
            isUploading={totalUploading} fileError={fileError} getWarrantyInfo={getWarrantyInfo}
          />
        );
      default:
        return <p>Estado de orden no reconocido.</p>;
    }
  };

  return (
    <div className="bg-sunken/50 min-h-screen pb-40">
      {order.status !== OrderStatus.OPEN && (
        <header className="sticky top-0 bg-sunken/90 backdrop-blur-sm z-20 flex items-center justify-between p-4">
            <button onClick={() => navigate(-1)} className="p-2 bg-raised rounded-full shadow-sm"><ChevronLeft size={20} /></button>
            <div className="text-center">
                <p className="text-xs font-bold uppercase">Expediente</p>
                <div className="flex items-center gap-2">
                    <h1 className="text-lg font-black">#{order.orderNumber} • {order.serviceName}</h1>
                    {currentUser?.role === 'admin' && (
                        <button onClick={handleEditServiceName} className="text-ink-faint hover:text-blue-500 transition-colors">
                            <PenLine size={16} />
                        </button>
                    )}
                </div>
            </div>
            <div className="w-10 h-10"></div>
        </header>
      )}
      {fileError && <div className="fixed bottom-4 right-4 z-[200] bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded-lg shadow-lg"><p className="font-bold">Error de Archivo</p><p>{fileError}</p></div>}
      {renderContent()}

      {/* ─── Seguimiento (historial del tiquete) ─── */}
      <section className="mx-4 mt-4 bg-raised rounded-2xl shadow-sm border border-line-soft p-5">
        <h3 className="font-bold text-ink mb-4 flex items-center gap-2">
          <History size={18} className="text-primary" /> Seguimiento
        </h3>
        <SeguimientoTimeline seguimientos={seguimientos} users={users} />
      </section>
    </div>
  );
};

export default OrderDetail;