import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { ServiceOrder, OrderStatus, User } from '../types';
import { useData, useEnsureEquipment } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { useValidatedActions } from './useValidatedActions';
import { ServiceOrderSchema } from '../schemas/order.schema';
import { compressImage } from '../utils/index';
import PERMISSIONS, { ROLES, hasPermission } from '../permissions';
import { useSupabaseStorage } from './useSupabaseStorage';
import { blobToBase64 } from '../utils/blobConverter';
import { useConnectivityStatus } from './useConnectivityStatus';
import { safeFileName, storageObjectFromPublicUrl } from '../utils/storagePath';
import { localDateISO } from '../utils/date';
import { notify } from '../utils/notify';
import { confirmDialog } from '../utils/dialog';

const TIME_REGEX = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;

const initialFormData = {
  orderType: 'Preventivo' as 'Correctivo' | 'Preventivo',
  clientId: '',
  selectedEquipmentIds: [] as string[],
  serviceName: 'MTTO PREVENTIVO GENERAL',
  description: '',
  technicianId: '',
  date: '', // se fija al montar con la fecha local (ver newFormData)
  time: '08:00',
  duration: '01:00',
  priority: 'Media' as 'Baja' | 'Media' | 'Alta' | 'Urgente',
  warrantyPeriod: 90,
};

/** Datos del formulario de nueva orden / edición de orden. */
export type OrderFormData = typeof initialFormData;
export type OrderPriority = OrderFormData['priority'];

/** Formulario vacío con la fecha de hoy en hora local, calculada al abrirlo. */
const newFormData = (): OrderFormData => ({ ...initialFormData, date: localDateISO() });

export const useOrderForm = () => {
  const { clients, equipment, users, orders } = useData();
  useEnsureEquipment();
  const { addValidated, updateValidated } = useValidatedActions();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const isEditMode = !!id;
  const connectivityStatus = useConnectivityStatus();
  const newOrderIdRef = useRef(crypto.randomUUID());

  // Supabase storage hook for order photos
  const { uploadBase64, deleteFile } = useSupabaseStorage({ bucket: 'order-photos' });
  // Fotos quitadas del formulario: se borran de Storage solo después de guardar la orden.
  const removedEvidenceRef = useRef<string[]>([]);

  const [formData, setFormData] = useState(newFormData);
  const [isServiceNameManuallySet, setIsServiceNameManuallySet] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [notification, setNotification] = useState<{ show: boolean; title: string; message: string; type: 'error' | 'success' }>({ show: false, title: '', message: '', type: 'error' });
  const [initialEvidence, setInitialEvidence] = useState<(string | Blob)[]>([]);

  // Effect to load data from localStorage ONLY IN EDIT MODE
  useEffect(() => {
    if (isEditMode && id) {
      const savedData = localStorage.getItem(`order-form-${id}`);
      if (savedData) {
        setFormData(JSON.parse(savedData));
      } else {
        const orderToEdit = orders.find(o => o.id === id);
        if (orderToEdit) {
          setFormData(prev => ({
            ...prev,
            orderType: orderToEdit.orderType,
            clientId: orderToEdit.clientId || '',
            selectedEquipmentIds: orderToEdit.equipmentIds || [],
            serviceName: orderToEdit.serviceName,
            description: orderToEdit.description,
            technicianId: orderToEdit.technicianId,
            date: orderToEdit.scheduledDate,
            time: orderToEdit.timeSlot,
            priority: orderToEdit.priority,
            warrantyPeriod: orderToEdit.warrantyPeriod || 0,
            duration: (() => {
              if (orderToEdit.scheduledEndTime && orderToEdit.timeSlot) {
                const [sh, sm] = orderToEdit.timeSlot.split(':').map(Number);
                const [eh, em] = orderToEdit.scheduledEndTime.split(':').map(Number);
                if (!isNaN(sh) && !isNaN(sm) && !isNaN(eh) && !isNaN(em)) {
                  const totalMins = (eh * 60 + em) - (sh * 60 + sm);
                  if (totalMins > 0) {
                    return `${Math.floor(totalMins / 60).toString().padStart(2, '0')}:${(totalMins % 60).toString().padStart(2, '0')}`;
                  }
                }
              }
              return '01:00';
            })(),
          }));
          setInitialEvidence(orderToEdit.initialPhotos || []);
          setIsServiceNameManuallySet(true);
        }
      }
    }
  }, [id, isEditMode, orders]);

  // Effect to save data to localStorage ONLY IN EDIT MODE
  useEffect(() => {
    if (isEditMode && id) {
      localStorage.setItem(`order-form-${id}`, JSON.stringify(formData));
    }
  }, [formData, id, isEditMode]);

  // FINAL FIX: Effect to handle data passed from navigation (e.g., GlobalCalendar)
  useEffect(() => {
    const stateFromNavigation = location.state as any;

    if (stateFromNavigation && !isEditMode) {
      const mergedState = { ...newFormData(), ...stateFromNavigation };
      const dateCandidate = stateFromNavigation.date || stateFromNavigation.start;

      if (dateCandidate) {
        try {
          const d = new Date(dateCandidate);
          if (!isNaN(d.getTime())) {
            mergedState.date = localDateISO(d);
            const hours = d.getHours().toString().padStart(2, '0');
            const minutes = d.getMinutes().toString().padStart(2, '0');
            mergedState.time = `${hours}:${minutes}`;
          }
        } catch (e) {
          console.error('Could not parse date from navigation state:', dateCandidate, e);
        }
      }

      setFormData(mergedState);
      setIsServiceNameManuallySet(false);
      window.history.replaceState(null, '');
    }
  }, [location.state, isEditMode]);

  // Auto-generate service name
  useEffect(() => {
    if (isServiceNameManuallySet) return;
    const type = formData.orderType.toUpperCase();
    const names = equipment
      .filter(e => formData.selectedEquipmentIds.includes(e.id))
      .map(e => e.name)
      .filter(Boolean);
    const newServiceName = names.length > 0
      ? `MTTO ${type} DE ${names.join(', ')}`.toUpperCase()
      : `MTTO ${type} GENERAL`;

    if (formData.serviceName !== newServiceName) {
      setFormData(prev => ({ ...prev, serviceName: newServiceName }));
    }
  }, [formData.orderType, formData.selectedEquipmentIds, equipment, isServiceNameManuallySet, formData.serviceName]);

  const endTime = useMemo(() => {
    if (TIME_REGEX.test(formData.time) && TIME_REGEX.test(formData.duration)) {
      const [sh, sm] = formData.time.split(':').map(Number);
      const [dh, dm] = formData.duration.split(':').map(Number);
      const totalM = (sh * 60 + sm) + (dh * 60 + dm);
      return `${(Math.floor(totalM / 60) % 24).toString().padStart(2, '0')}:${(totalM % 60).toString().padStart(2, '0')}`;
    }
    return '--:--';
  }, [formData.time, formData.duration]);

  const warrantyExpiration = useMemo(() => {
    const order = isEditMode ? orders.find(o => o.id === id) : null;
    const baseDate = order?.endTime || formData.date;
    if (baseDate && formData.warrantyPeriod) {
      try {
        const d = new Date(baseDate.split('T')[0] + 'T12:00:00');
        d.setDate(d.getDate() + formData.warrantyPeriod);
        return d.toISOString().split('T')[0];
      } catch (e) {
        return '';
      }
    }
    return '';
  }, [formData.date, formData.warrantyPeriod, id, isEditMode, orders]);

  const selectedClient = useMemo(() => clients.find(c => c.id === formData.clientId), [formData.clientId, clients]);
  const assignableRoles: User['role'][] = useMemo(() => [ROLES.ADMIN, ROLES.SUPERVISOR, ROLES.TECHNICIAN], []);

  const nextOrderNumber = useMemo(() => {
    if (id) {
      const existing = orders.find(o => o.id === id);
      if (existing) return existing.orderNumber;
    }
    const orderNumbers = orders.map(o => o.orderNumber).filter((n): n is number => n !== undefined);
    return (orderNumbers.length > 0 ? Math.max(...orderNumbers) : 0) + 1;
  }, [orders, id]);

  const handleServiceNameChange = (newServiceName: string) => {
    setFormData(prev => ({ ...prev, serviceName: newServiceName.toUpperCase() }));
    setIsServiceNameManuallySet(true);
  };

  const handleAddImage = useCallback(async (files: File[]) => {
    if (!files || files.length === 0) return;
    setLoadingMessage(`Comprimiendo ${files.length} imagen(es)...`);
    const compressedBlobs: Blob[] = [];
    try {
      const blobs = await Promise.all(files.map(file => compressImage(file)));
      compressedBlobs.push(...blobs);
      setInitialEvidence(prev => [...prev, ...blobs]);
    } catch (err) {
      console.error('Error al comprimir:', err);
      setNotification({ show: true, title: 'Error de Compresión', message: 'Hubo un error al comprimir las imágenes.', type: 'error' });
      setLoadingMessage('');
      return;
    }
    setLoadingMessage(`Subiendo ${files.length} imagen(es)...`);
    const orderIdForPath = id || newOrderIdRef.current;

    const uploadPromises = compressedBlobs.map(async (blob, index) => {
      const fileName = `${Date.now()}_${safeFileName(files[index].name)}`;
      const storagePath = `orders/${orderIdForPath}/initialPhotos/${fileName}`;
      try {
        if (connectivityStatus.isOnline) {
          const { url, error } = await uploadBase64(storagePath, await blobToBase64(blob));
          if (error) throw new Error(error);
          return url!;
        } else {
          return blobToBase64(blob);
        }
      } catch (e) {
        console.error('Error uploading image:', e);
        throw e;
      }
    });

    try {
      const urls = await Promise.all(uploadPromises);
      // Cada Blob se cambia por la URL de su propia subida (no por la posición en la
      // lista, que incluye las fotos que ya estaban).
      setInitialEvidence(prev => prev.map(item => {
        const uploaded = compressedBlobs.indexOf(item as Blob);
        return uploaded === -1 ? item : urls[uploaded];
      }));
    } catch (error) {
      console.error('Error al subir imágenes:', error);
      setNotification({ show: true, title: 'Error de Subida', message: 'No se pudo subir las imágenes. Se quitarán de la lista.', type: 'error' });
      setInitialEvidence(prev => prev.filter(item => !(item instanceof Blob)));
    } finally {
      setLoadingMessage('');
    }
  }, [id, connectivityStatus, uploadBase64]);

  const removeEvidence = useCallback(async (evidenceToRemove: string | Blob) => {
    if (loadingMessage) return;
    if (!(await confirmDialog({ message: '¿Seguro que quieres eliminar esta imagen?', danger: true }))) return;
    setInitialEvidence(prev => prev.filter(item => item !== evidenceToRemove));
    if (typeof evidenceToRemove === 'string' && storageObjectFromPublicUrl(evidenceToRemove)) {
      removedEvidenceRef.current.push(evidenceToRemove);
    }
  }, [loadingMessage]);

  const purgeRemovedEvidence = useCallback(async () => {
    const urls = removedEvidenceRef.current.splice(0);
    for (const url of urls) {
      const obj = storageObjectFromPublicUrl(url);
      if (obj?.bucket !== 'order-photos') continue;
      const { error } = await deleteFile(obj.path);
      if (error) console.error('Error al eliminar de Storage:', error);
    }
  }, [deleteFile]);

  const toggleEquipment = (equipmentId: string) => {
    setFormData(prev => {
      const newSelectedIds = prev.selectedEquipmentIds.includes(equipmentId)
        ? prev.selectedEquipmentIds.filter(item => item !== equipmentId)
        : [...prev.selectedEquipmentIds, equipmentId];
      return { ...prev, selectedEquipmentIds: newSelectedIds };
    });
    setIsServiceNameManuallySet(false);
  };

  const getTechLoad = useCallback((techId: string) => orders.filter(o => o.technicianId === techId && o.status !== OrderStatus.CLOSED).length, [orders]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (initialEvidence.some(e => e instanceof Blob)) {
      setNotification({ show: true, title: 'Imágenes Cargando', message: 'Por favor espera a que todas las imágenes terminen de subirse.', type: 'error' });
      return;
    }
    if (!formData.description.trim() || !formData.technicianId) {
      setNotification({ show: true, title: 'Incompleto', message: 'Faltan campos obligatorios (Técnico o Descripción).', type: 'error' });
      return;
    }

    setLoadingMessage(id ? 'Guardando Cambios...' : 'Creando Orden...');

    try {
      const currentOrder = id ? orders.find(o => o.id === id) : null;
      const orderData: Omit<ServiceOrder, 'id' | 'createdAt' | 'updatedAt'> = {
        name: formData.serviceName?.toUpperCase() || '',
        companyId: currentUser?.companyId ?? '',
        orderNumber: nextOrderNumber,
        equipmentIds: formData.selectedEquipmentIds,
        technicianId: formData.technicianId,
        scheduledDate: formData.date,
        timeSlot: formData.time,
        scheduledEndTime: endTime,
        description: formData.description,
        status: currentOrder ? currentOrder.status : OrderStatus.PENDING,
        initialPhotos: initialEvidence as string[],
        procedures: currentOrder?.procedures || ['Inspección Inicial'],
        orderType: formData.orderType,
        serviceName: formData.serviceName.toUpperCase(),
        priority: formData.priority,
        warrantyPeriod: formData.warrantyPeriod,
        warrantyExpiration: warrantyExpiration,
        clientId: formData.clientId || undefined,
        clientName: selectedClient?.name,
        closingData: currentOrder?.closingData || {},
      };

      if (id) {
        if (!currentUser || !hasPermission(currentUser.role, PERMISSIONS.UPDATE_ORDER)) throw new Error('Permiso denegado.');
        await updateValidated('orders', id, { ...orderData, updatedAt: new Date().toISOString() }, ServiceOrderSchema);
        await purgeRemovedEvidence();
        localStorage.removeItem(`order-form-${id}`);
        notify.success('Orden actualizada');
        navigate(`/orders/${id}`);
      } else {
        if (!currentUser || !hasPermission(currentUser.role, PERMISSIONS.CREATE_ORDER)) throw new Error('Permiso denegado.');
        const newOrderId = await addValidated('orders', { ...orderData, id: newOrderIdRef.current }, ServiceOrderSchema);
        await purgeRemovedEvidence();
        notify.success(`Orden ${nextOrderNumber} creada`);
        navigate(`/orders/${newOrderId}`);
      }
    } catch (error) {
      console.error('Error al guardar:', error);
      setNotification({ show: true, title: 'Error', message: (error as Error).message || 'No se pudo guardar la orden.', type: 'error' });
    } finally {
      setLoadingMessage('');
    }
  };

  return {
    formData, setFormData, loadingMessage, notification, setNotification,
    isEditMode, id, nextOrderNumber, endTime, warrantyExpiration,
    selectedClient, assignableRoles, users, equipment, clients, orders,
    initialEvidence, handleAddImage, removeEvidence, handleServiceNameChange,
    toggleEquipment, getTechLoad, handleSubmit,
  };
};