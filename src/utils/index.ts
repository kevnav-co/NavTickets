import { notify } from './notify';

export const MAX_IMAGE_SIZE_MB = 7;
export const MAX_VIDEO_SIZE_MB = 10;

/**
 * Valida el tamaño de un archivo y muestra alerta si excede el límite.
 * Retorna true si es válido, false si no.
 */
export const validateFile = (file: File, type: 'image' | 'video' = 'image'): boolean => {
  const limitMB = type === 'video' ? MAX_VIDEO_SIZE_MB : MAX_IMAGE_SIZE_MB;
  if (file.size > limitMB * 1024 * 1024) {
    notify.error(`El archivo excede el límite máximo de ${limitMB} MB.`);
    return false;
  }
  return true;
};


// Re-exportar para mantener un único punto de importación
export * from './imageCompression';
export * from './gpsCache';
export * from './connectivity';
