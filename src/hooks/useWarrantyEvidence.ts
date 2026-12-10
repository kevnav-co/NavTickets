import { useState } from 'react';
import { ServiceOrder, WarrantyJob } from '../types';
import { compressImage } from '../utils/imageCompression';
import { blobToBase64 } from '../utils/blobConverter';
import { safeFileName, storageObjectFromPublicUrl } from '../utils/storagePath';
import { useConnectivityStatus } from './useConnectivityStatus';
import { useSupabaseStorage } from './useSupabaseStorage';

const BUCKET = 'order-photos';

/**
 * Fotos del trabajo de garantía en curso (el último de `order.warrantyJobs`). Con
 * conexión se suben a Storage; sin conexión se guardan como base64 hasta sincronizar.
 */
export function useWarrantyEvidence(
  order: ServiceOrder,
  onUpdateOrder: (changes: Partial<ServiceOrder>) => Promise<void>,
  setCurrentWarrantyEvidence: (update: (string | Blob)[] | ((prev: (string | Blob)[]) => (string | Blob)[])) => void,
) {
  const { isOnline } = useConnectivityStatus();
  const { uploadBase64, deleteFile } = useSupabaseStorage({ bucket: BUCKET });
  const [isWarrantyUploading, setIsWarrantyUploading] = useState(false);

  const lastJobIndex = (order.warrantyJobs?.length || 0) - 1;
  const cloneJobs = (): WarrantyJob[] => JSON.parse(JSON.stringify(order.warrantyJobs || []));

  const uploadWarrantyImages = async (files: File[]) => {
    if (!files || files.length === 0 || lastJobIndex < 0) return;

    setIsWarrantyUploading(true);
    try {
      const urls = await Promise.all(files.map(async (file) => {
        const compressed = await compressImage(file);
        if (!compressed) throw new Error(`No se pudo comprimir ${file.name}`);
        const base64 = await blobToBase64(compressed);
        if (!isOnline) return base64;

        const filePath = `orders/${order.id}/warrantyJobs/${Date.now()}_${safeFileName(file.name)}`;
        const { url, error } = await uploadBase64(filePath, base64);
        if (error || !url) throw new Error(error || 'Subida sin URL');
        return url;
      }));

      const updatedJobs = cloneJobs();
      updatedJobs[lastJobIndex].evidenceImages = [...(updatedJobs[lastJobIndex].evidenceImages || []), ...urls];
      await onUpdateOrder({ warrantyJobs: updatedJobs });
      setCurrentWarrantyEvidence(prev => [...prev.filter(item => typeof item === 'string'), ...urls]);
    } catch (error) {
      console.error('Error uploading warranty images:', error);
    } finally {
      setIsWarrantyUploading(false);
    }
  };

  const removeWarrantyImage = async (indexOrUrl: number | string) => {
    if (lastJobIndex < 0) return;
    const updatedJobs = cloneJobs();
    const images = (updatedJobs[lastJobIndex].evidenceImages || []) as string[];
    const urlToDelete = typeof indexOrUrl === 'number' ? images[indexOrUrl] : indexOrUrl;
    if (!urlToDelete) return;

    const remaining = typeof indexOrUrl === 'number'
      ? images.filter((_, i) => i !== indexOrUrl)
      : images.filter(url => url !== indexOrUrl);

    try {
      updatedJobs[lastJobIndex].evidenceImages = remaining;
      await onUpdateOrder({ warrantyJobs: updatedJobs });
      setCurrentWarrantyEvidence(remaining);

      // El archivo se borra cuando la orden ya no lo referencia.
      const object = storageObjectFromPublicUrl(urlToDelete);
      if (object?.bucket === BUCKET) await deleteFile(object.path);
    } catch (error) {
      console.error('Error deleting warranty image:', error);
    }
  };

  return { isWarrantyUploading, uploadWarrantyImages, removeWarrantyImage };
}
