// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach, afterAll } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { OrderStatus } from '../types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Colombia (UTC−5): permite comprobar que la fecha por defecto es la local, no la UTC.
// Se restaura al final para no cambiar la zona de otros archivos del mismo proceso.
const previousTZ = process.env.TZ;
process.env.TZ = 'America/Bogota';
afterAll(() => {
  if (previousTZ === undefined) delete process.env.TZ;
  else process.env.TZ = previousTZ;
});

const BASE = 'https://x.supabase.co/storage/v1/object/public/order-photos/c1/';

const state = {
  isOnline: true,
  confirm: true,
  calls: [] as string[],
  orders: [] as Array<Record<string, unknown>>,
  role: 'admin',
};

vi.mock('../context/DataContext', () => ({
  useData: () => ({
    clients: [{ id: 'cl1', name: 'Plásticos del Sur' }],
    equipment: [
      { id: 'e1', name: 'Inyectora 1' },
      { id: 'e2', name: 'Extrusora' },
    ],
    users: [],
    orders: state.orders,
  }),
  useEnsureEquipment: () => {},
}));
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ currentUser: { id: 'u1', role: state.role, companyId: 'c1' } }),
}));
vi.mock('./useValidatedActions', () => ({
  useValidatedActions: () => ({
    addValidated: async (table: string, data: { id: string }) => {
      state.calls.push(`add:${table}:${JSON.stringify(data)}`);
      return data.id;
    },
    updateValidated: async (table: string, id: string, data: unknown) => {
      state.calls.push(`update:${table}:${id}:${JSON.stringify(data)}`);
    },
  }),
}));
vi.mock('./useConnectivityStatus', () => ({
  useConnectivityStatus: () => ({ isOnline: state.isOnline }),
}));
let uploads = 0;
vi.mock('./useSupabaseStorage', () => ({
  useSupabaseStorage: () => ({
    uploadBase64: async (path: string) => {
      state.calls.push(`upload:${path}`);
      uploads++;
      return { url: `${BASE}${path}#${uploads}`, error: null };
    },
    deleteFile: async (path: string) => {
      state.calls.push(`delete:${path}`);
      return { error: null };
    },
  }),
}));
vi.mock('../utils/index', () => ({ compressImage: async (f: File) => new Blob([f.name]) }));
vi.mock('../utils/blobConverter', () => ({ blobToBase64: async () => 'data:image/png;base64,AAAA' }));
vi.mock('../utils/notify', () => ({ notify: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('../utils/dialog', () => ({ confirmDialog: async () => state.confirm }));

import { useOrderForm } from './useOrderForm';

type Api = ReturnType<typeof useOrderForm>;

let root: Root | null = null;
let api!: Api;
let path = '';

function Probe() {
  api = useOrderForm();
  path = useLocation().pathname;
  return null;
}

const mount = async (entry: string | { pathname: string; state: unknown } = '/orders/new') => {
  root = createRoot(document.createElement('div'));
  await act(async () =>
    root!.render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/orders/new" element={<Probe />} />
          <Route path="/orders/edit/:id" element={<Probe />} />
          <Route path="/orders/:id" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    ),
  );
};

const submit = () => act(() => api.handleSubmit({ preventDefault() {} } as React.FormEvent));

describe('useOrderForm', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T01:30:00Z')); // 11/12/2026 20:30 en Colombia
    localStorage.clear();
    state.isOnline = true;
    state.confirm = true;
    state.calls = [];
    state.orders = [];
    state.role = 'admin';
    uploads = 0;
  });

  afterEach(async () => {
    await act(async () => root?.unmount());
    root = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('orden nueva', () => {
    it('la fecha por defecto es la de hoy en hora local, no la UTC', async () => {
      await mount();
      expect(api.formData.date).toBe('2026-12-11');
      expect(api.isEditMode).toBe(false);
    });

    it('nombra el servicio según tipo y máquinas hasta que el usuario lo escribe', async () => {
      await mount();
      expect(api.formData.serviceName).toBe('MTTO PREVENTIVO GENERAL');
      await act(async () => api.toggleEquipment('e1'));
      await act(async () => api.toggleEquipment('e2'));
      expect(api.formData.serviceName).toBe('MTTO PREVENTIVO DE INYECTORA 1, EXTRUSORA');

      await act(async () => api.handleServiceNameChange('cambio de rodamientos'));
      await act(async () => api.setFormData(prev => ({ ...prev, orderType: 'Correctivo' })));
      expect(api.formData.serviceName).toBe('CAMBIO DE RODAMIENTOS');

      // Cambiar las máquinas vuelve al nombre automático.
      await act(async () => api.toggleEquipment('e2'));
      expect(api.formData.serviceName).toBe('MTTO CORRECTIVO DE INYECTORA 1');
    });

    it('calcula la hora de fin, también pasada la medianoche', async () => {
      await mount();
      await act(async () => api.setFormData(prev => ({ ...prev, time: '08:30', duration: '02:45' })));
      expect(api.endTime).toBe('11:15');
      await act(async () => api.setFormData(prev => ({ ...prev, time: '23:00', duration: '02:00' })));
      expect(api.endTime).toBe('01:00');
      await act(async () => api.setFormData(prev => ({ ...prev, time: '25:00' })));
      expect(api.endTime).toBe('--:--');
    });

    it('el número de orden es el mayor más uno', async () => {
      state.orders = [{ id: 'a', orderNumber: 7 }, { id: 'b', orderNumber: 12 }, { id: 'c' }];
      await mount();
      expect(api.nextOrderNumber).toBe(13);
    });

    it('toma fecha y hora locales del calendario', async () => {
      // 11/12/2026 21:15 en Colombia = 12/12 02:15 UTC.
      await mount({ pathname: '/orders/new', state: { start: '2026-12-12T02:15:00Z', clientId: 'cl1' } });
      expect(api.formData.date).toBe('2026-12-11');
      expect(api.formData.time).toBe('21:15');
      expect(api.formData.clientId).toBe('cl1');
    });
  });

  describe('fotos iniciales', () => {
    it('al añadir una foto con otra ya cargada, cada una queda con su propia URL', async () => {
      await mount();
      await act(() => api.handleAddImage([new File(['1'], 'primera.png')]));
      await act(() => api.handleAddImage([new File(['2'], 'placa del motor.png')]));

      expect(api.initialEvidence).toHaveLength(2);
      expect(api.initialEvidence[0]).toMatch(/initialPhotos\/\d+_primera\.png#1$/);
      expect(api.initialEvidence[1]).toMatch(/initialPhotos\/\d+_placa_del_motor\.png#2$/);
      expect(api.loadingMessage).toBe('');
    });

    it('sube a la carpeta de la orden con el mismo id con que se creará', async () => {
      state.orders = [];
      await mount();
      await act(() => api.handleAddImage([new File(['1'], 'a.png')]));
      const folder = /orders\/([^/]+)\/initialPhotos/.exec(state.calls[0])![1];

      await act(async () => api.setFormData(prev => ({ ...prev, description: 'Ruido', technicianId: 't1' })));
      await submit();
      const added = JSON.parse(state.calls.find(c => c.startsWith('add:'))!.slice('add:orders:'.length));
      expect(added.id).toBe(folder);
      expect(path).toBe(`/orders/${folder}`);
    });

    it('sin conexión guarda la foto en base64', async () => {
      state.isOnline = false;
      await mount();
      await act(() => api.handleAddImage([new File(['1'], 'a.png')]));
      expect(api.initialEvidence).toEqual(['data:image/png;base64,AAAA']);
      expect(state.calls).toEqual([]);
    });

    it('al quitar una foto, la borra de Storage solo después de guardar', async () => {
      const url = `${BASE}orders/o1/initialPhotos/1_a.png`;
      state.orders = [{ id: 'o1', orderNumber: 3, status: OrderStatus.PENDING, initialPhotos: [url], technicianId: 't1', description: 'x', serviceName: 'S', orderType: 'Preventivo', scheduledDate: '2026-12-10', timeSlot: '08:00' }];
      await mount('/orders/edit/o1');
      await act(() => api.removeEvidence(url));
      expect(api.initialEvidence).toEqual([]);
      expect(state.calls).toEqual([]);

      await submit();
      expect(state.calls.map(c => c.split(':')[0])).toEqual(['update', 'delete']);
      expect(state.calls[1]).toBe('delete:c1/orders/o1/initialPhotos/1_a.png');
    });

    it('si el usuario no confirma, la foto se queda', async () => {
      state.confirm = false;
      await mount();
      await act(() => api.handleAddImage([new File(['1'], 'a.png')]));
      const [photo] = api.initialEvidence;
      await act(() => api.removeEvidence(photo));
      expect(api.initialEvidence).toEqual([photo]);
    });
  });

  describe('guardar', () => {
    it('crea la orden pendiente con la empresa del usuario y la hora de fin', async () => {
      state.orders = [{ id: 'z', orderNumber: 4 }];
      await mount();
      await act(async () =>
        api.setFormData(prev => ({ ...prev, clientId: 'cl1', description: 'Fuga de aceite', technicianId: 't1', time: '09:00', duration: '01:30' })),
      );
      await submit();

      const added = JSON.parse(state.calls[0].slice('add:orders:'.length));
      expect(added).toMatchObject({
        companyId: 'c1',
        orderNumber: 5,
        status: OrderStatus.PENDING,
        scheduledDate: '2026-12-11',
        timeSlot: '09:00',
        scheduledEndTime: '10:30',
        clientName: 'Plásticos del Sur',
        technicianId: 't1',
      });
    });

    it('exige técnico y descripción', async () => {
      await mount();
      await submit();
      expect(state.calls).toEqual([]);
      expect(api.notification).toMatchObject({ show: true, title: 'Incompleto' });
    });

    it('un técnico no puede crear órdenes', async () => {
      state.role = 'technician';
      await mount();
      await act(async () => api.setFormData(prev => ({ ...prev, description: 'x', technicianId: 't1' })));
      await submit();
      expect(state.calls).toEqual([]);
      expect(api.notification).toMatchObject({ show: true, message: 'Permiso denegado.' });
    });
  });

  describe('edición', () => {
    const order = {
      id: 'o1', orderNumber: 9, status: OrderStatus.OPEN, orderType: 'Correctivo', clientId: 'cl1',
      equipmentIds: ['e1'], serviceName: 'REVISIÓN', description: 'Vibración', technicianId: 't1',
      scheduledDate: '2026-12-10', timeSlot: '08:15', scheduledEndTime: '10:45', priority: 'Alta', warrantyPeriod: 30,
    };

    it('carga la orden, calcula la duración y conserva estado y número', async () => {
      state.orders = [order];
      await mount('/orders/edit/o1');
      expect(api.isEditMode).toBe(true);
      expect(api.formData).toMatchObject({ serviceName: 'REVISIÓN', duration: '02:30', time: '08:15', priority: 'Alta' });
      expect(api.nextOrderNumber).toBe(9);

      await submit();
      expect(state.calls[0]).toMatch(/^update:orders:o1:/);
      const data = JSON.parse(state.calls[0].replace(/^update:orders:o1:/, ''));
      expect(data).toMatchObject({ status: OrderStatus.OPEN, orderNumber: 9 });
      expect(localStorage.getItem('order-form-o1')).toBeNull();
      expect(path).toBe('/orders/o1');
    });

    it('si hay un borrador guardado de esta orden, lo usa', async () => {
      state.orders = [order];
      localStorage.setItem('order-form-o1', JSON.stringify({ ...order, description: 'Borrador sin guardar', duration: '01:00', date: '2026-12-10', time: '08:15', selectedEquipmentIds: [] }));
      await mount('/orders/edit/o1');
      expect(api.formData.description).toBe('Borrador sin guardar');
    });
  });
});
