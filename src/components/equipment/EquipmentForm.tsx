import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { Equipment, OrderStatus } from '../../types';
import { useData, useEnsureEquipment } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useValidatedActions } from '../../hooks/useValidatedActions';
import { EquipmentSchema } from '../../schemas/equipment.schema';
import PERMISSIONS, { hasPermission } from '../../permissions';
import { X, Save, Loader2 } from 'lucide-react';
import { compressImage, validateFile } from '../../utils/index';
import ClientSearchModal from '../shared/ClientSearchModal';
import { useFileHandler } from '../../hooks/useFileHandler';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { appendDictation, useSpeechDictation } from '../../hooks/useSpeechDictation';
import { nextSerialNumber } from '../../utils/equipmentForm';
import { notify } from '../../utils/notify';
import EquipmentIdentitySection from './form/EquipmentIdentitySection';
import EquipmentTechnicalSection from './form/EquipmentTechnicalSection';
import EquipmentMaintenanceSection from './form/EquipmentMaintenanceSection';

const createInitialFormData = (): Partial<Equipment> => ({
  id: crypto.randomUUID(),
  name: '',
  description: '',
  serialNumber: '',
  clientId: '',
  voltage: '110V',
  gasType: 'No usa',
  status: 'Activa',
  imageUrl: '',
  lastMaintenanceDate: new Date().toISOString().split('T')[0],
  maintenanceFrequency: 3,
});

const EquipmentForm: React.FC = () => {
  const { clients, equipment, orders } = useData();
  useEnsureEquipment();
  const { addValidated, updateValidated } = useValidatedActions();
  const { currentUser } = useAuth();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const isEditMode = !!id;

  const localStorageKey = isEditMode ? `equipment-form-${id}` : 'new-equipment-form';
  const stableInitial = useMemo(() => createInitialFormData(), []);
  const [formData, setFormData] = useLocalStorage<Partial<Equipment>>(localStorageKey, stableInitial);
  const [validationErrors, setValidationErrors] = useState<{ [key: string]: string }>({});
  const initialLoad = useRef(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDataLoaded, setIsDataLoaded] = useState(false);
  const [showClientSearch, setShowClientSearch] = useState(false);

  const dictation = useSpeechDictation(text =>
    setFormData(prev => ({ ...prev, description: appendDictation(prev.description, text) })));

  const { 
    isUploading,
    error: fileError,
    handleUpload,
    handleRemove
  } = useFileHandler({
    doc: formData as Equipment,
    updateDoc: async (updates) => {
      if (isEditMode && id) {
        await updateValidated('equipment', id, updates, EquipmentSchema);
      }
      setFormData(prev => ({...prev, ...updates}));
    },
    storagePath: 'equipment',
  });

  const selectedClient = useMemo(() => clients.find(c => c.id === formData.clientId), [formData.clientId, clients]);

  const generateNextSerial = useMemo(() => nextSerialNumber(equipment || []), [equipment]);

  useEffect(() => {
    if (isDataLoaded || !Array.isArray(clients) || !Array.isArray(equipment) || !Array.isArray(orders)) return;

    if (isEditMode) {
      if (initialLoad.current) {
        const itemToEdit = equipment.find(e => e.id === id);
        if (itemToEdit) {
           if (JSON.stringify(formData) === JSON.stringify(stableInitial)) {
              const lastClosedOrder = orders.filter(o => o.equipmentIds.includes(itemToEdit.id) && o.status === OrderStatus.CLOSED).sort((a,b) => new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime())[0];
              setFormData({...itemToEdit, lastMaintenanceDate: lastClosedOrder?.scheduledDate || itemToEdit.lastMaintenanceDate });
           }
        } else {
            navigate('/equipment');
        }
        initialLoad.current = false;
      }
    } else {
      const prefill = location.state as Partial<Equipment> || {};
       if (initialLoad.current) {
        setFormData(prev => ({ ...stableInitial, ...prev, ...prefill, serialNumber: generateNextSerial }));
        initialLoad.current = false;
       }
    }
    setIsDataLoaded(true);
  }, [id, equipment, clients, orders, isEditMode, navigate, location.state, generateNextSerial, formData, setFormData, isDataLoaded, stableInitial]);


  const validateForm = () => {
    const errors: { [key: string]: string } = {};
    if (!formData.name) {
      errors.name = 'El nombre del equipo es obligatorio.';
    }
    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePhotoFile = async (file: File) => {
    if (!validateFile(file)) return;
    try {
      const compressedBlob = await compressImage(file);
      const imageFile = new File([compressedBlob], file.name, { type: compressedBlob.type, lastModified: Date.now() });
      await handleUpload([imageFile], 'imageUrl', false);
    } catch (err) {
      notify.error('Error al procesar la imagen');
      console.error(err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    const permissionNeeded = isEditMode ? PERMISSIONS.UPDATE_EQUIPMENT : PERMISSIONS.CREATE_EQUIPMENT;
    if (!currentUser || !hasPermission(currentUser.role, permissionNeeded)) {
        notify.error('No tienes permiso para realizar esta acción.');
        return;
    }

    if (equipment && formData.serialNumber && equipment.some(i => i.serialNumber === formData.serialNumber && i.id !== id)) { 
      setValidationErrors({ serialNumber: "El S/N ya está registrado." });
      return;
    }
    
    setIsSubmitting(true);
    try {
        const { id: _formId, ...dataToSave } = formData;

        if (isEditMode && id) {
            await updateValidated('equipment', id, dataToSave, EquipmentSchema);
            notify.success('Máquina actualizada con éxito');
            window.localStorage.removeItem(localStorageKey);
            const returnTo = (location.state as { returnTo?: string } | null)?.returnTo;
            if (returnTo) {
                navigate(returnTo, { state: { updatedEquipmentId: id }, replace: true });
            } else {
                navigate(`/equipment/${id}`);
            }
        } else {
            if (!currentUser?.companyId) {
                notify.error('No se pudo determinar la empresa del usuario.');
                return;
            }
            // OJO RLS: addItem NO inyecta companyId; el INSERT exige
            // company_id = current_company_id(), así que va en el payload.
            await addValidated('equipment', { ...dataToSave, id: formData.id, companyId: currentUser.companyId }, EquipmentSchema);
            notify.success('Máquina registrada con éxito');
            window.localStorage.removeItem(localStorageKey);
            navigate('/equipment');
        }
    } catch (error) {
        console.error("Error saving equipment:", error);
        notify.error("No se pudo guardar la máquina.");
    } finally {
        setIsSubmitting(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    let finalValue: string | number = value;

    if (name === 'maintenanceFrequency') {
      finalValue = parseInt(value, 10);
    } else if (name === 'name') {
      finalValue = value.toUpperCase();
    }
    
    setFormData(prev => ({ ...prev, [name]: finalValue }));
    if (validationErrors[name]) {
      setValidationErrors(prev => { const newErrors = {...prev}; delete newErrors[name]; return newErrors; });
    }
  };

  if (!isDataLoaded || !clients) return <div className="w-full h-screen flex items-center justify-center"><Loader2 className="animate-spin text-ink-faint" size={40}/></div>;

  return (
    <>
      {showClientSearch && (
        <ClientSearchModal
          clients={clients}
          onSelect={(c) => {
            setFormData(prev => ({ ...prev, clientId: c.id }));
            setShowClientSearch(false);
          }}
          onClose={() => setShowClientSearch(false)}
          onAddNew={() => navigate('/clients/new')}
        />
      )}

      {fileError && <div className="fixed top-5 right-5 bg-red-100 text-red-700 p-4 rounded-lg z-50">{fileError}</div>}

      <div className="min-h-screen bg-sunken/50">
        <header className="px-5 py-4 flex items-center justify-between border-b border-line-soft sticky top-0 bg-raised/80 backdrop-blur-md z-40 shadow-sm">
          <button onClick={() => navigate(-1)} aria-label="Cerrar" className="p-2 -ml-2 bg-sunken text-ink-faint rounded-full hover:bg-line transition-colors"><X size={20} /></button>
          <h1 className="text-sm font-black text-ink uppercase tracking-[0.2em]">{isEditMode ? 'Editar Máquina' : 'Nueva Máquina'}</h1>
          <div className="w-10"></div>
        </header>

        <div className="w-full max-w-2xl mx-auto p-4 pb-24">
          <form id="equipment-form" onSubmit={handleSubmit} className="w-full space-y-6">
            <EquipmentIdentitySection
              formData={formData}
              errors={validationErrors}
              selectedClient={selectedClient}
              isUploading={isUploading}
              onChange={handleInputChange}
              onPatch={updates => setFormData(prev => ({ ...prev, ...updates }))}
              onPhotoFile={handlePhotoFile}
              onRemovePhoto={() => handleRemove(formData.imageUrl!, 'imageUrl', false)}
              onOpenClientSearch={() => setShowClientSearch(true)}
            />
            <EquipmentTechnicalSection
              formData={formData}
              errors={validationErrors}
              onChange={handleInputChange}
              isListening={dictation.isListening}
              onToggleDictation={dictation.toggle}
            />
            <EquipmentMaintenanceSection formData={formData} onChange={handleInputChange} />
            <div className="pt-6">
              <button form="equipment-form" type="submit" disabled={isSubmitting || isUploading} className="w-full bg-primary text-white py-5 rounded-[1.5rem] font-black text-sm uppercase tracking-[0.2em] shadow-2xl shadow-red-900/30 active:scale-[0.98] transition-all disabled:opacity-60 flex items-center justify-center gap-3 group">
                {isSubmitting || isUploading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <>
                    <Save size={20} />
                    <span>{isEditMode ? 'Actualizar Máquina' : 'Registrar Máquina'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};

export default EquipmentForm;
