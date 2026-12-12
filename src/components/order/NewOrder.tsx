import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useOrderForm } from '../../hooks/useOrderForm';
import { useAuth } from '../../context/AuthContext';
import { X, AlertCircle, ChevronRight, Loader2 } from 'lucide-react';
import ClientSearchModal from '../shared/ClientSearchModal';
import AvailabilityModal from './AvailabilityModal';
import PERMISSIONS, { hasPermission } from '../../permissions';
import { appendDictation, useSpeechDictation } from '../../hooks/useSpeechDictation';
import OrderTypePriorityPicker from './new/OrderTypePriorityPicker';
import ClientEquipmentPicker from './new/ClientEquipmentPicker';
import ServiceDetailsSection from './new/ServiceDetailsSection';
import ScheduleSection from './new/ScheduleSection';
import InitialPhotosSection from './new/InitialPhotosSection';

const today = new Date().toISOString().split('T')[0];

/** Alta y edición de una orden de servicio. */
const NewOrder: React.FC = () => {
  const {
    formData, setFormData, loadingMessage, notification, setNotification,
    isEditMode, id, nextOrderNumber, endTime,
    selectedClient, assignableRoles, users, equipment, clients, orders,
    initialEvidence, handleAddImage, removeEvidence, handleServiceNameChange,
    toggleEquipment, getTechLoad, handleSubmit,
  } = useOrderForm();

  const { currentUser, impersonation } = useAuth();
  const navigate = useNavigate();
  const [showClientSearch, setShowClientSearch] = useState(false);
  const [showAvailability, setShowAvailability] = useState(false);

  const dictation = useSpeechDictation(text =>
    setFormData(prev => ({ ...prev, description: appendDictation(prev.description, text) })));

  const patch = (updates: Partial<typeof formData>) => setFormData(prev => ({ ...prev, ...updates }));

  const technicians = useMemo(
    () => users.filter(u => u.role && (assignableRoles as readonly string[]).includes(u.role)),
    [users, assignableRoles],
  );

  // El borrador de una orden nueva no sobrevive a salir del formulario.
  useEffect(() => () => {
    if (!id) window.localStorage.removeItem('new-order-form');
  }, [id]);

  const role = currentUser?.role;
  const allowed = !!currentUser && hasPermission(role, isEditMode ? PERMISSIONS.UPDATE_ORDER : PERMISSIONS.CREATE_ORDER);
  if (!allowed) return <Navigate to="/" />;

  // Super admin sin vista previa no puede crear órdenes
  if (!isEditMode && role === 'super_admin' && !impersonation) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-sunken p-6">
        <div className="bg-raised rounded-3xl p-8 text-center max-w-md shadow-lg">
          <AlertCircle size={48} className="text-yellow-500 mx-auto mb-4" />
          <h1 className="text-2xl font-black text-ink mb-2">No hay empresa seleccionada</h1>
          <p className="text-ink-soft mb-6">Para crear una orden, activa una vista previa desde el panel de administración.</p>
          <button onClick={() => navigate('/')} className="w-full bg-primary text-white py-3 rounded-xl font-bold">Volver</button>
        </div>
      </div>
    );
  }

  const title = id ? 'Editar Orden' : `${formData.orderType === 'Preventivo' ? 'MP' : 'MC'}-${nextOrderNumber}`;

  return (
    <div className="bg-sunken/50 min-h-screen pb-24">
      {notification.show && (
        <div className="fixed inset-0 z-[150] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm animate-in fade-in" role="alertdialog" aria-modal="true" aria-labelledby="order-notice-title">
          <div className="bg-raised rounded-[2rem] p-8 w-full max-w-xs shadow-2xl border-t-4 border-red-500 text-center animate-in zoom-in-95">
            <div className="bg-red-50 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 text-red-500"><AlertCircle size={24} /></div>
            <h3 id="order-notice-title" className="font-black text-ink mb-2 uppercase tracking-tight">{notification.title}</h3>
            <p className="text-sm text-ink-soft mb-6 font-medium leading-relaxed">{notification.message}</p>
            <button onClick={() => setNotification({ ...notification, show: false })} className="w-full bg-gray-900 text-white py-3.5 rounded-2xl text-xs font-black uppercase tracking-widest shadow-xl active:scale-95 transition-all">Entendido</button>
          </div>
        </div>
      )}

      {showClientSearch && (
        <ClientSearchModal
          clients={clients}
          onSelect={(c) => { patch({ clientId: c.id, selectedEquipmentIds: [] }); setShowClientSearch(false); }}
          onClose={() => setShowClientSearch(false)}
          onAddNew={() => { navigate('/clients/new'); setShowClientSearch(false); }}
        />
      )}

      {showAvailability && formData.technicianId && (
        <AvailabilityModal
          technician={users.find(u => u.id === formData.technicianId)!}
          orders={orders}
          onClose={() => setShowAvailability(false)}
          initialDate={formData.date}
          onApplyTime={(d, t, dur) => { patch({ date: d, time: t, duration: dur }); setShowAvailability(false); }}
        />
      )}

      <header className="px-5 py-4 flex items-center justify-between border-b border-line-soft sticky top-0 bg-raised/80 backdrop-blur-md z-40 shadow-sm">
        <button onClick={() => navigate(-1)} aria-label="Cerrar" className="p-2 -ml-2 bg-sunken text-ink-faint rounded-full hover:bg-line transition-colors"><X size={20} /></button>
        <h1 className="text-sm font-black text-ink uppercase tracking-[0.2em]">{title}</h1>
        <div className="w-10"></div>
      </header>

      <form onSubmit={handleSubmit} className="p-4 space-y-6 max-w-2xl mx-auto w-full">
        <OrderTypePriorityPicker orderType={formData.orderType} priority={formData.priority} onChange={patch} />

        <ClientEquipmentPicker
          clientId={formData.clientId}
          selectedClient={selectedClient}
          selectedEquipmentIds={formData.selectedEquipmentIds}
          equipment={equipment}
          canCreateClient={hasPermission(role, PERMISSIONS.CREATE_CLIENT)}
          canCreateEquipment={hasPermission(role, PERMISSIONS.CREATE_EQUIPMENT)}
          onOpenClientSearch={() => setShowClientSearch(true)}
          onClearClient={() => patch({ clientId: '', selectedEquipmentIds: [] })}
          onToggleEquipment={toggleEquipment}
        />

        <ServiceDetailsSection
          formData={formData}
          technicians={technicians}
          getTechLoad={getTechLoad}
          isListening={dictation.isListening}
          onToggleDictation={dictation.toggle}
          onServiceNameChange={handleServiceNameChange}
          onChange={patch}
          onShowAvailability={() => setShowAvailability(true)}
        />

        <ScheduleSection formData={formData} minDate={isEditMode ? undefined : today} endTime={endTime} onChange={patch} />

        <InitialPhotosSection images={initialEvidence} loadingMessage={loadingMessage} onAdd={handleAddImage} onRemove={removeEvidence} />

        <button type="submit" disabled={!!loadingMessage || !formData.description.trim() || !formData.technicianId} className="w-full bg-primary text-white py-5 rounded-[1.5rem] font-black text-sm uppercase tracking-[0.2em] shadow-2xl shadow-red-900/30 active:scale-[0.98] transition-all disabled:opacity-60 mt-4 flex items-center justify-center gap-3 group">
          {loadingMessage
            ? (<><Loader2 size={20} className="animate-spin" /><span>{loadingMessage}</span></>)
            : (<><span>{isEditMode ? 'Guardar Cambios' : 'Crear Orden'}</span><ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" /></>)}
        </button>
      </form>
    </div>
  );
};

export default NewOrder;
