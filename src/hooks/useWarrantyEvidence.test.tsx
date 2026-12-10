// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { OrderStatus, ServiceOrder } from '../types';

const state = { isOnline: true, calls: [] as string[] };

vi.mock('./useConnectivityStatus', () => ({
  useConnectivityStatus: () => ({ isOnline: state.isOnline, text: state.isOnline ? 'Híbrido' : 'Offline' }),
}));
vi.mock('./useSupabaseStorage', () => ({
  useSupabaseStorage: () => ({
    uploadBase64: async (path: string) => {
      state.calls.push(`upload:${path}`);
      return { url: `https://x.supabase.co/storage/v1/object/public/order-photos/c1/${path}`, error: null };
    },
    deleteFile: async (path: string) => {
      state.calls.push(`delete:${path}`);
      return { error: null };
    },
  }),
}));
vi.mock('../utils/imageCompression', () => ({ compressImage: async (f: File) => f }));
vi.mock('../utils/blobConverter', () => ({ blobToBase64: async () => 'data:image/png;base64,AAAA' }));

import { useWarrantyEvidence } from './useWarrantyEvidence';

type Api = ReturnType<typeof useWarrantyEvidence>;

const order = (images: string[] = []): ServiceOrder => ({
  id: 'o1',
  status: OrderStatus.OPEN,
  isUnderWarrantyReview: true,
  warrantyJobs: [{ reopenedAt: '2026-12-01T10:00:00Z', evidenceImages: images }],
} as unknown as ServiceOrder);

const mount = (o: ServiceOrder) => {
  let api!: Api;
  const onUpdateOrder = vi.fn(async (changes: Partial<ServiceOrder>) => {
    state.calls.push(`update:${JSON.stringify(changes.warrantyJobs?.[0]?.evidenceImages)}`);
  });
  const setEvidence = vi.fn();
  function Probe() {
    api = useWarrantyEvidence(o, onUpdateOrder, setEvidence);
    return null;
  }
  act(() => createRoot(document.createElement('div')).render(<Probe />));
  return { api: () => api, onUpdateOrder, setEvidence };
};

const photo = new File(['x'], 'foto de campo.png', { type: 'image/png' });

describe('useWarrantyEvidence', () => {
  beforeEach(() => {
    state.isOnline = true;
    state.calls = [];
  });

  it('con conexión (también en la PWA instalada, «Híbrido») sube la foto a Storage', async () => {
    const { api } = mount(order());
    await act(() => api().uploadWarrantyImages([photo]));
    expect(state.calls[0]).toMatch(/^upload:orders\/o1\/warrantyJobs\/\d+_foto_de_campo\.png$/);
    expect(state.calls[1]).toContain('object/public/order-photos/c1/orders/o1/warrantyJobs/');
  });

  it('sin conexión guarda la foto en base64 sin subirla', async () => {
    state.isOnline = false;
    const { api } = mount(order());
    await act(() => api().uploadWarrantyImages([photo]));
    expect(state.calls).toEqual(['update:["data:image/png;base64,AAAA"]']);
  });

  it('al quitar una foto, primero la saca de la orden y después borra el archivo', async () => {
    const url = 'https://x.supabase.co/storage/v1/object/public/order-photos/c1/orders/o1/a.png';
    const { api, setEvidence } = mount(order([url, 'data:image/png;base64,BBBB']));
    await act(() => api().removeWarrantyImage(0));
    expect(state.calls).toEqual(['update:["data:image/png;base64,BBBB"]', 'delete:c1/orders/o1/a.png']);
    expect(setEvidence).toHaveBeenCalledWith(['data:image/png;base64,BBBB']);
  });

  it('no borra archivos de otro bucket ni fotos en base64', async () => {
    const { api } = mount(order(['data:image/png;base64,BBBB', 'https://x.supabase.co/storage/v1/object/public/company-assets/logo.png']));
    await act(() => api().removeWarrantyImage(0));
    await act(() => api().removeWarrantyImage('https://x.supabase.co/storage/v1/object/public/company-assets/logo.png'));
    expect(state.calls.filter(c => c.startsWith('delete:'))).toEqual([]);
  });
});
