import React, { createContext, useContext, useMemo, useCallback, useState } from 'react';
import { Client, ServiceOrder, Equipment, User, AppNotification, OrderStatus, InventoryItem } from '../types';
import { useSupabaseQuery } from '../hooks/useSupabaseQuery';
import { useSupabaseActions } from '../hooks/useSupabaseActions';
import { useSupabaseStorage } from '../hooks/useSupabaseStorage';
import { useSyncManager } from '../hooks/useSyncManager';
import { hasPersistedSession } from '../services/supabase';
import { cacheOwnerKey, offlineCache } from '../hooks/useOfflineCache';
import { useAuth } from './AuthContext';

interface DataContextType {
  clients: Client[];
  orders: ServiceOrder[];
  equipment: Equipment[];
  inventoryItems: InventoryItem[];
  users: User[];
  notifications: AppNotification[];
  loading: boolean;
  error: Error | null;
  isUploading: boolean;
  isRefreshing: boolean;
  isEquipmentLoaded: boolean;
  isInventoryLoaded: boolean;
  isNotificationsLoaded: boolean;
  getClientById: (id: string) => Client | undefined;
  getOrderById: (id: string) => ServiceOrder | undefined;
  getEquipmentById: (id: string) => Equipment | undefined;
  getInventoryItemById: (id: string) => InventoryItem | undefined;
  addItem: (collectionName: string, data: any) => Promise<string>;
  updateItem: (collectionName: string, id: string, data: any) => Promise<void>;
  deleteItem: (collectionName: string, item: any) => Promise<void>;
  uploadFile: (file: File, path: string) => Promise<string>;
  forceRefresh: () => void;
  completeOrderAndUpdateEquipment: (order: ServiceOrder, closingData: Partial<ServiceOrder>) => Promise<void>;
  loadEquipment: () => Promise<void>;
  loadInventory: () => Promise<void>;
  loadNotifications: () => Promise<void>;
  pendingCount: number;
  isSyncing: boolean;
}

export const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const companyId = currentUser?.companyId;

  // ─── State para lazy loading ──────────────────────────────────────────────
  const [isEquipmentLoaded, setIsEquipmentLoaded] = useState(false);
  const [isInventoryLoaded, setIsInventoryLoaded] = useState(false);
  const [isNotificationsLoaded, setIsNotificationsLoaded] = useState(false);

  // ─── Queries críticas: cargar inmediato (necesarias para render inicial) ───
  // `currentUser` queda en nulo en dos casos muy distintos: ante el formulario de
  // entrada, y cuando alguien que ya entró se queda sin cobertura, porque el
  // perfil se pide por red. En el segundo hay que leer de la caché local, que es
  // de lo que vive la aplicación en campo; en el primero no, y así la pantalla de
  // entrada no abre IndexedDB ni descarga Dexie. La sesión guardada distingue uno
  // de otro sin tocar la red.
  const hasSession = !!currentUser;
  const hasStoredSession = useMemo(() => hasPersistedSession(), []);

  // La caché local es de un usuario en una empresa: se fija antes de que las
  // consultas la lean (en sus efectos), así nunca se muestran datos de otro.
  offlineCache.setOwner(cacheOwnerKey(currentUser?.id, companyId));
  const canReadData = hasSession || hasStoredSession;

  const clientsQuery = useSupabaseQuery<Client>('clients', {
    table: 'clients',
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    realtime: true,
    enabled: canReadData,
    forceOffline: !hasSession,
  });
  const ordersQuery = useSupabaseQuery<ServiceOrder>('orders', {
    table: 'orders',
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    realtime: true,
    enabled: canReadData,
    forceOffline: !hasSession,
  });
  const usersQuery = useSupabaseQuery<User>('users', {
    table: 'users',
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    realtime: true,
    enabled: canReadData,
    forceOffline: !hasSession,
  });

  // ─── Queries no críticas: lazy load (equipment, notifications) ─────────────
  const equipmentQuery = useSupabaseQuery<Equipment>('equipment', {
    table: 'equipment',
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    realtime: isEquipmentLoaded,
    forceOffline: !hasSession,
    enabled: isEquipmentLoaded,
  });

  const inventoryQuery = useSupabaseQuery<InventoryItem>('inventory_items', {
    table: 'inventory_items',
    filters: companyId ? [{ column: 'company_id', operator: 'eq', value: companyId }] : [],
    realtime: isInventoryLoaded,
    forceOffline: !hasSession,
    enabled: isInventoryLoaded,
  });

  // Filtrar por user_id (no company_id): las notificaciones son por usuario.
  // La política RLS en BD hace user_id = id del usuario autenticado.
  const notificationsQuery = useSupabaseQuery<AppNotification>('notifications', {
    table: 'notifications',
    filters: currentUser?.id ? [{ column: 'user_id', operator: 'eq', value: currentUser.id }] : [],
    realtime: isNotificationsLoaded,
    forceOffline: !hasSession,
    enabled: isNotificationsLoaded,
  });

  // ─── CRUD con cola offline ─────────────────────────────────────────────
  const { addItem: addItemRaw, updateItem: updateItemRaw, deleteItem: deleteItemRaw } = useSupabaseActions();
  const { uploadFile: uploadFileRaw, isUploading } = useSupabaseStorage({ bucket: 'order-photos' });
  const { pendingCount, isSyncing } = useSyncManager(canReadData);

  // ─── Loading combinado: SOLO queries críticas ──────────────────────────
  const loading = hasSession && (
    clientsQuery.loading || ordersQuery.loading || usersQuery.loading
  );
  const error = clientsQuery.error || ordersQuery.error || usersQuery.error;

  // ─── Helpers ────────────────────────────────────────────────────────────
  const getClientById = useCallback((id: string) => clientsQuery.data.find(c => c.id === id), [clientsQuery.data]);
  const getOrderById = useCallback((id: string) => ordersQuery.data.find(o => o.id === id), [ordersQuery.data]);
  const getEquipmentById = useCallback((id: string) => equipmentQuery.data.find(e => e.id === id), [equipmentQuery.data]);
  const getInventoryItemById = useCallback((id: string) => inventoryQuery.data.find(i => i.id === id), [inventoryQuery.data]);

  // ─── Lazy load functions ────────────────────────────────────────────────
  const loadEquipment = useCallback(async () => {
    if (!isEquipmentLoaded) {
      setIsEquipmentLoaded(true);
      // El hook useSupabaseQuery se reactivará automáticamente al cambiar realtime de false a true
      // y al tener isEquipmentLoaded = true, el efecto interno disparará fetchData
      await equipmentQuery.refetch();
    }
  }, [isEquipmentLoaded, equipmentQuery]);

  const loadInventory = useCallback(async () => {
    if (!isInventoryLoaded) {
      setIsInventoryLoaded(true);
      await inventoryQuery.refetch();
    }
  }, [isInventoryLoaded, inventoryQuery]);

  const loadNotifications = useCallback(async () => {
    if (!isNotificationsLoaded) {
      setIsNotificationsLoaded(true);
      await notificationsQuery.refetch();
    }
  }, [isNotificationsLoaded, notificationsQuery]);

  // ─── Wrappers de CRUD ──────────────────────────────────────────────────
  const addItem = useCallback(async (collectionName: string, data: any): Promise<string> => {
    const result = await addItemRaw(collectionName, data);
    if (result.data?.id) return result.data.id;
    throw new Error(result.error || 'Error al crear');
  }, [addItemRaw]);

  const updateItem = useCallback(async (collectionName: string, id: string, data: any): Promise<void> => {
    const result = await updateItemRaw(collectionName, id, data);
    if (result.error) throw new Error(result.error);
  }, [updateItemRaw]);

  const deleteItem = useCallback(async (collectionName: string, item: any): Promise<void> => {
    const id = typeof item === 'string' ? item : item.id;
    const result = await deleteItemRaw(collectionName, id);
    if (result.error) throw new Error(result.error);
  }, [deleteItemRaw]);

  // ─── Upload ────────────────────────────────────────────────────────────
  const uploadFile = useCallback(async (file: File, path: string): Promise<string> => {
    const result = await uploadFileRaw(path, file);
    if (result.url) return result.url;
    throw new Error(result.error || 'Error al subir archivo');
  }, [uploadFileRaw]);

  // ─── Complete order + update equipment maintenance ─────────────────────
  const completeOrderAndUpdateEquipment = useCallback(async (order: ServiceOrder, closingData: Partial<ServiceOrder>) => {
    if (!order?.id) throw new Error('Invalid order data');
    const endTime = new Date().toISOString();
    const finalOrderData = { ...closingData, status: OrderStatus.CLOSED, endTime };
    await updateItemRaw('orders', order.id, finalOrderData);
    if (order.equipmentIds?.length) {
      await Promise.all(order.equipmentIds.map(equipmentId =>
        updateItemRaw('equipment', equipmentId, { lastMaintenanceDate: endTime.split('T')[0] })
      ));
    }
  }, [updateItemRaw]);

  // ─── Force refresh ────────────────────────────────────────────────────
  const [refreshKey, setRefreshKey] = useState(0);
  const forceRefresh = useCallback(() => setRefreshKey(k => k + 1), []);

  const value = useMemo(() => ({
    clients: clientsQuery.data,
    orders: ordersQuery.data,
    equipment: equipmentQuery.data,
    inventoryItems: inventoryQuery.data,
    users: usersQuery.data,
    notifications: notificationsQuery.data,
    loading,
    error: error ? new Error(error) : null,
    isUploading,
    isRefreshing: isSyncing,
    isEquipmentLoaded,
    isInventoryLoaded,
    isNotificationsLoaded,
    getClientById,
    getOrderById,
    getEquipmentById,
    getInventoryItemById,
    addItem,
    updateItem,
    deleteItem,
    uploadFile,
    forceRefresh,
    completeOrderAndUpdateEquipment,
    loadEquipment,
    loadInventory,
    loadNotifications,
    pendingCount,
    isSyncing,
  }), [
    clientsQuery.data, ordersQuery.data, equipmentQuery.data, inventoryQuery.data, usersQuery.data, notificationsQuery.data,
    loading, error, isUploading, isSyncing,
    isEquipmentLoaded, isInventoryLoaded, isNotificationsLoaded,
    getClientById, getOrderById, getEquipmentById, getInventoryItemById,
    addItem, updateItem, deleteItem, uploadFile, forceRefresh, completeOrderAndUpdateEquipment,
    loadEquipment, loadInventory, loadNotifications,
    pendingCount, refreshKey,
  ]);

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

export const useData = (): DataContextType => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within a DataProvider');
  return context;
};
