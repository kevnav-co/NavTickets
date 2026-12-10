import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ServiceOrder, User, WarrantyJob } from '../types';
import { useLocalStorage } from './useLocalStorage';

/** Claves de localStorage del borrador de cierre de una orden. */
export const closingDraftKeys = (orderId: string) => ({
  tasks: `tasks-${orderId}`,
  approverName: `approverName-${orderId}`,
  approverId: `approverId-${orderId}`,
  techSig: `techSig-${orderId}`,
  clientSig: `clientSig-${orderId}`,
  addObs: `addObs-${orderId}`,
  warrantyEv: `warrantyEv-${orderId}`,
});

interface DraftChanges {
  tasks?: string[];
  observations?: string;
  techSig?: string | null;
  clientSig?: string | null;
}

/**
 * Borrador del cierre de una orden en curso (procedimientos, observaciones, aprobación,
 * firmas y fotos de garantía). Vive en localStorage para sobrevivir a una recarga sin
 * conexión y se guarda en la orden con `saveDraft`. En una revisión por garantía el
 * borrador corresponde al último trabajo de garantía; si no, a `closingData`.
 */
export function useOrderClosingDraft(
  order: ServiceOrder,
  technician: User | undefined,
  onUpdateOrder: (changes: Partial<ServiceOrder>) => Promise<void>,
) {
  const navigate = useNavigate();
  const location = useLocation();
  const initialLoad = useRef(true);
  const keys = closingDraftKeys(order.id);

  const currentJob = useMemo(() =>
    order.isUnderWarrantyReview && order.warrantyJobs && order.warrantyJobs.length > 0
      ? order.warrantyJobs[order.warrantyJobs.length - 1]
      : undefined
  , [order.isUnderWarrantyReview, order.warrantyJobs]);

  const [tasks, setTasks] = useLocalStorage<string[]>(keys.tasks, []);
  const [approverName, setApproverName] = useLocalStorage<string>(keys.approverName, '');
  const [approverId, setApproverId] = useLocalStorage<string>(keys.approverId, '');
  const [techSignature, setTechSignature] = useLocalStorage<string | null>(keys.techSig, null);
  const [clientSignature, setClientSignature] = useLocalStorage<string | null>(keys.clientSig, null);
  const [additionalObservations, setAdditionalObservations] = useLocalStorage<string>(keys.addObs, '');
  const [currentWarrantyEvidence, setCurrentWarrantyEvidence] = useLocalStorage<(string | Blob)[]>(keys.warrantyEv, []);

  const [newTask, setNewTask] = useState('');
  const [editingTask, setEditingTask] = useState<{ index: number; text: string } | null>(null);

  // Recién reabierta por garantía: el borrador anterior no aplica al nuevo trabajo.
  useEffect(() => {
    if (location.state?.fromWarrantyReopen) {
      setTasks([]);
      setAdditionalObservations('');
      setClientSignature(null);
      setCurrentWarrantyEvidence([]);
      [keys.tasks, keys.addObs, keys.clientSig, keys.warrantyEv].forEach(key => window.localStorage.removeItem(key));
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location, navigate, setTasks, setAdditionalObservations, setClientSignature, setCurrentWarrantyEvidence, keys.tasks, keys.addObs, keys.clientSig, keys.warrantyEv]);

  // Primera carga: el borrador parte de lo guardado en la orden. Si el técnico tiene firma
  // registrada y la orden aún no, se usa la suya.
  useEffect(() => {
    if (!initialLoad.current) return;
    let signatureToSet: string | null = null;
    let draftUpdate: Partial<ServiceOrder> | null = null;

    if (order.isUnderWarrantyReview) {
      const jobSignature = currentJob?.technicianSignature;
      setTasks(currentJob?.tasksPerformed || []);
      setAdditionalObservations(currentJob?.additionalComments || '');
      setClientSignature(currentJob?.clientSignature || null);
      setCurrentWarrantyEvidence(currentJob?.evidenceImages || []);

      if (!jobSignature && technician?.signature) {
        signatureToSet = technician.signature;
        const lastJobIndex = (order.warrantyJobs?.length || 0) - 1;
        if (lastJobIndex >= 0) {
          const updatedJobs = [...(order.warrantyJobs || [])];
          updatedJobs[lastJobIndex] = { ...updatedJobs[lastJobIndex], technicianSignature: signatureToSet };
          draftUpdate = { warrantyJobs: updatedJobs };
        }
      } else {
        signatureToSet = jobSignature || null;
      }
    } else {
      const closingSignature = order.closingData?.technicianSignature;
      setTasks(order.closingData?.tasksPerformed || []);
      setAdditionalObservations(order.closingData?.additionalComments || '');
      setApproverName(order.closingData?.approverName || '');
      setApproverId(order.closingData?.approverId || '');
      setClientSignature(order.closingData?.clientSignature || null);

      if (!closingSignature && technician?.signature) {
        signatureToSet = technician.signature;
        draftUpdate = { closingData: { ...order.closingData, technicianSignature: signatureToSet } };
      } else {
        signatureToSet = closingSignature || null;
      }
    }

    setTechSignature(signatureToSet);
    if (draftUpdate) onUpdateOrder(draftUpdate);
    initialLoad.current = false;
  }, [order, currentJob, technician, setTasks, setAdditionalObservations, setApproverName, setApproverId, setTechSignature, setClientSignature, setCurrentWarrantyEvidence, onUpdateOrder]);

  /** Guarda el borrador en la orden; `changes` lleva los valores recién editados. */
  const saveDraft = async (changes: DraftChanges = {}) => {
    const data = {
      tasks: changes.tasks ?? tasks,
      observations: changes.observations ?? additionalObservations,
      techSignature: changes.techSig !== undefined ? changes.techSig : techSignature,
      clientSignature: changes.clientSig !== undefined ? changes.clientSig : clientSignature,
    };

    if (order.isUnderWarrantyReview) {
      const lastJobIndex = (order.warrantyJobs?.length || 0) - 1;
      if (lastJobIndex < 0) return;
      const updatedJobs: WarrantyJob[] = JSON.parse(JSON.stringify(order.warrantyJobs || []));
      const job = updatedJobs[lastJobIndex];
      updatedJobs[lastJobIndex] = {
        ...job,
        tasksPerformed: data.tasks,
        additionalComments: data.observations,
        technicianSignature: data.techSignature,
        clientSignature: data.clientSignature,
        technicianId: job.technicianId || order.technicianId,
      };
      await onUpdateOrder({ warrantyJobs: updatedJobs });
      return;
    }

    await onUpdateOrder({
      closingData: {
        ...order.closingData,
        tasksPerformed: data.tasks,
        approverName,
        approverId,
        technicianSignature: data.techSignature,
        clientSignature: data.clientSignature,
        additionalComments: data.observations,
      },
    });
  };

  /** Borra el borrador local (al cerrar la orden o el trabajo de garantía). */
  const clearDraft = useCallback(() => {
    Object.values(closingDraftKeys(order.id)).forEach(key => window.localStorage.removeItem(key));
  }, [order.id]);

  const addTask = () => {
    const next = [...tasks, newTask];
    setTasks(next);
    setNewTask('');
    saveDraft({ tasks: next });
  };

  const removeTask = (index: number) => {
    const next = tasks.filter((_, i) => i !== index);
    setTasks(next);
    saveDraft({ tasks: next });
  };

  const updateTask = () => {
    if (!editingTask) return;
    const next = [...tasks];
    next[editingTask.index] = editingTask.text;
    setTasks(next);
    setEditingTask(null);
    saveDraft({ tasks: next });
  };

  return {
    currentJob,
    tasks, newTask, setNewTask, editingTask, setEditingTask, addTask, removeTask, updateTask,
    approverName, setApproverName, approverId, setApproverId,
    techSignature, setTechSignature, clientSignature, setClientSignature,
    additionalObservations, setAdditionalObservations,
    currentWarrantyEvidence, setCurrentWarrantyEvidence,
    saveDraft, clearDraft,
  };
}
