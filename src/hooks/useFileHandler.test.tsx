// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BASE = 'https://x.supabase.co/storage/v1/object/public';

const state = {
  isOnline: true,
  bucket: '',
  calls: [] as string[],
  uploadError: null as string | null,
};

vi.mock('./useConnectivityStatus', () => ({
  useConnectivityStatus: () => ({ isOnline: state.isOnline }),
}));
vi.mock('./useSupabaseStorage', () => ({
  useSupabaseStorage: ({ bucket }: { bucket: string }) => {
    state.bucket = bucket;
    return {
      uploadBase64: async (path: string) => {
        state.calls.push(`upload:${path}`);
        if (state.uploadError) return { url: null, error: state.uploadError };
        return { url: `${BASE}/${bucket}/c1/${path}`, error: null };
      },
      deleteFile: async (path: string) => {
        state.calls.push(`delete:${path}`);
        return { error: null };
      },
    };
  },
}));
vi.mock('../utils/imageCompression', () => ({ compressImage: async (f: File) => f }));
vi.mock('../utils/blobConverter', () => ({ blobToBase64: async () => 'data:image/png;base64,AAAA' }));

import { useFileHandler } from './useFileHandler';

type Doc = { id: string; photos?: string[]; mainPhoto?: string | null };
type Api = ReturnType<typeof useFileHandler<Doc>>;

let root: Root;

const mount = (doc: Doc, storagePath = 'orders', updateImpl?: () => Promise<void>) => {
  let api!: Api;
  const updateDoc = vi.fn(async (changes: Partial<Doc>) => {
    state.calls.push(`update:${JSON.stringify(changes)}`);
    if (updateImpl) await updateImpl();
  });
  function Probe() {
    api = useFileHandler<Doc>({ doc, updateDoc, storagePath });
    return null;
  }
  root = createRoot(document.createElement('div'));
  act(() => root.render(<Probe />));
  return { api: () => api, updateDoc };
};

const photo = (name = 'foto de campo.png') => new File(['x'], name, { type: 'image/png' });
const stored = (path: string, bucket = 'order-photos') => `${BASE}/${bucket}/c1/${path}`;

describe('useFileHandler', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    state.isOnline = true;
    state.calls = [];
    state.uploadError = null;
  });

  it('elige el bucket según la ruta', () => {
    mount({ id: 'e1' }, 'equipment');
    expect(state.bucket).toBe('equipment-photos');
    mount({ id: 'o1' }, 'orders');
    expect(state.bucket).toBe('order-photos');
  });

  describe('subir', () => {
    it('con conexión sube con nombre seguro y añade la URL a la lista sin repetir', async () => {
      const prev = stored('orders/o1/photos/1_a.png');
      const { api } = mount({ id: 'o1', photos: [prev] });
      await act(() => api().handleUpload([photo()], 'photos', true));

      expect(state.calls[0]).toMatch(/^upload:orders\/o1\/photos\/\d+_foto_de_campo\.png$/);
      const update = JSON.parse(state.calls[1].slice('update:'.length));
      expect(update.photos).toHaveLength(2);
      expect(update.photos[0]).toBe(prev);
      expect(update.photos[1]).toMatch(/order-photos\/c1\/orders\/o1\/photos\/\d+_foto_de_campo\.png$/);
      expect(api().isUploading).toBe(false);
      expect(api().error).toBeNull();
    });

    it('aplana listas anidadas antiguas al añadir', async () => {
      state.isOnline = false;
      const { api, updateDoc } = mount({ id: 'o1', photos: [['a'], 'b'] as unknown as string[] });
      await act(() => api().handleUpload([photo()], 'photos', true));
      // Sin conexión: el valor nuevo es base64 y se suma a la lista aplanada.
      expect(updateDoc).toHaveBeenCalledWith({ photos: ['a', 'b', 'data:image/png;base64,AAAA'] });
    });

    it('al reemplazar una foto única, borra la anterior después de guardar', async () => {
      const old = stored('orders/o1/mainPhoto/1_vieja.png');
      const { api } = mount({ id: 'o1', mainPhoto: old });
      await act(() => api().handleUpload([photo('nueva.png')], 'mainPhoto'));
      expect(state.calls.map(c => c.split(':')[0])).toEqual(['upload', 'update', 'delete']);
      expect(state.calls[2]).toBe('delete:c1/orders/o1/mainPhoto/1_vieja.png');
    });

    it('no borra un archivo reemplazado de otro bucket', async () => {
      const { api } = mount({ id: 'o1', mainPhoto: stored('logo.png', 'company-assets') });
      await act(() => api().handleUpload([photo()], 'mainPhoto'));
      expect(state.calls.some(c => c.startsWith('delete:'))).toBe(false);
    });

    it('sin conexión guarda base64, no sube y no borra el archivo reemplazado', async () => {
      state.isOnline = false;
      const { api, updateDoc } = mount({ id: 'o1', mainPhoto: stored('orders/o1/mainPhoto/1_vieja.png') });
      await act(() => api().handleUpload([photo()], 'mainPhoto'));
      expect(updateDoc).toHaveBeenCalledWith({ mainPhoto: 'data:image/png;base64,AAAA' });
      expect(state.calls.filter(c => !c.startsWith('update:'))).toEqual([]);
    });

    it('si la subida falla, muestra el error y no toca el documento', async () => {
      state.uploadError = 'Payload too large';
      const { api, updateDoc } = mount({ id: 'o1', photos: [] });
      await act(() => api().handleUpload([photo()], 'photos', true));
      expect(updateDoc).not.toHaveBeenCalled();
      expect(api().error).toBe('Error al procesar archivos: Payload too large');
      expect(api().isUploading).toBe(false);
    });

    it('sin id del documento no sube nada', async () => {
      const { api } = mount({ id: '' });
      await act(() => api().handleUpload([photo()], 'photos', true));
      expect(state.calls).toEqual([]);
      expect(api().error).toBe('El documento no tiene un ID válido para subir archivos.');
    });
  });

  describe('quitar', () => {
    const a = stored('orders/o1/photos/1_a.png');
    const b = 'data:image/png;base64,BBBB';

    it('quita de la lista por índice y después borra el archivo', async () => {
      const { api } = mount({ id: 'o1', photos: [a, b] });
      await act(() => api().handleRemove(0, 'photos', true));
      expect(state.calls).toEqual([`update:${JSON.stringify({ photos: [b] })}`, 'delete:c1/orders/o1/photos/1_a.png']);
    });

    it('quita de la lista por URL; una foto en base64 no se borra de Storage', async () => {
      const { api } = mount({ id: 'o1', photos: [a, b] });
      await act(() => api().handleRemove(b, 'photos', true));
      expect(state.calls).toEqual([`update:${JSON.stringify({ photos: [a] })}`]);
    });

    it('una foto única queda en null', async () => {
      const { api, updateDoc } = mount({ id: 'o1', mainPhoto: a });
      await act(() => api().handleRemove(0, 'mainPhoto'));
      expect(updateDoc).toHaveBeenCalledWith({ mainPhoto: null });
      expect(state.calls).toContain('delete:c1/orders/o1/photos/1_a.png');
    });

    it('si no se pudo guardar el documento, no borra el archivo', async () => {
      const { api } = mount({ id: 'o1', photos: [a] }, 'orders', async () => {
        throw new Error('sin permiso');
      });
      await act(() => api().handleRemove(0, 'photos', true));
      expect(state.calls.some(c => c.startsWith('delete:'))).toBe(false);
      expect(api().error).toBe('Error al eliminar el archivo: sin permiso');
    });

    it('un índice fuera de rango no hace nada', async () => {
      const { api, updateDoc } = mount({ id: 'o1', photos: [a] });
      await act(() => api().handleRemove(5, 'photos', true));
      expect(updateDoc).not.toHaveBeenCalled();
    });
  });

  it('getFileUrl reutiliza un object URL por Blob y los revoca al desmontar', () => {
    const create = vi.fn(() => 'blob:1');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const { api } = mount({ id: 'o1' });
    const blob = new Blob(['x']);
    expect(api().getFileUrl('https://ya/es/url')).toBe('https://ya/es/url');
    expect(api().getFileUrl(blob)).toBe('blob:1');
    expect(api().getFileUrl(blob)).toBe('blob:1');
    expect(create).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
    expect(revoke).toHaveBeenCalledWith('blob:1');
  });
});
