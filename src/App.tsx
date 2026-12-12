
import React, { useState, useEffect, Suspense, useCallback } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ChangePasswordModal } from './components/layout/ChangePasswordModal';
import SignatureModal from './components/ui/SignatureModal';
import { TransferModal } from './components/Account/TransferModal';
import { ExpenseModal } from './components/Account/ExpenseModal';
import { AnnulmentConfirmModal } from './components/Account/AnnulmentConfirmModal';
import { DesktopSidebar } from './components/layout/DesktopSidebar';
import { Header } from './components/layout/Header';
import { MobileNavigation } from './components/layout/MobileNavigation';
import { InstallPWA } from './components/ui/InstallPWA';
import UpdateNotification from './components/ui/UpdateNotification';
import Login from './components/auth/Login';
import ForgotPassword from './components/auth/ForgotPassword';
import ResetPassword from './components/auth/ResetPassword';
import { ForcePasswordChange } from './components/auth/ForcePasswordChange';
import { CompanySuspended } from './components/auth/CompanySuspended';
import { useConnectivityStatus } from './hooks/useConnectivityStatus';
import { useBackgroundSync } from './hooks/useBackgroundSync';
import { RefreshCw, Save } from 'lucide-react';
import { LoadingFallback } from './components/ui/LoadingFallback';
import { useAuth } from './context/AuthContext';
import { useData } from './context/DataContext';
import { useModal } from './context/ModalContext';
import { CompanyProvider, useCompany } from './context/CompanyContext';
import { applyCompanyTheme } from './utils/theme';
import CustomPageRenderer from './components/custom/CustomPageRenderer';
import PERMISSIONS, { hasPermission, isTabVisible } from './permissions';

// --- LAZY LOADED COMPONENTS ---
const Dashboard = React.lazy(() => import('./components/dashboard/Dashboard'));
const Tasks = React.lazy(() => import('./components/task/Tasks'));
const Accounting = React.lazy(() => import('./components/Account/Accounting'));
const OrderList = React.lazy(() => import('./components/order/OrderList'));
const ClientManager = React.lazy(() => import('./components/client/ClientManager'));
const ClientDetail = React.lazy(() => import('./components/client/ClientDetail'));
const EquipmentManager = React.lazy(() => import('./components/equipment/EquipmentManager'));
const EquipmentDetail = React.lazy(() => import('./components/equipment/EquipmentDetail'));
const InventoryManager = React.lazy(() => import('./components/inventory/InventoryManager'));
const InventoryForm = React.lazy(() => import('./components/inventory/InventoryForm'));
const InventoryDetail = React.lazy(() => import('./components/inventory/InventoryDetail'));
const Reports = React.lazy(() => import('./components/reports/Reports'));
const UserManager = React.lazy(() => import('./components/user/UserManager'));
const UserDetail = React.lazy(() => import('./components/user/UserDetail'));
const UserForm = React.lazy(() => import('./components/user/UserForm'));
const OrderWorkflow = React.lazy(() => import('./components/order/OrderWorkflow'));
const NewOrder = React.lazy(() => import('./components/order/NewOrder'));
const ClientForm = React.lazy(() => import('./components/client/ClientForm'));
const EquipmentForm = React.lazy(() => import('./components/equipment/EquipmentForm'));
const ClientMap = React.lazy(() => import('./components/map/ClientMap'));
const AdminPanel = React.lazy(() => import('./components/admin/AdminPanel'));
const CompanyStats = React.lazy(() => import('./components/admin/CompanyStats'));
const SupportAdmin = React.lazy(() => import('./components/admin/SupportAdmin'));
const ServiceRequestInbox = React.lazy(() => import('./components/requests/ServiceRequestInbox'));

// --- CONSTANTS AND INTERFACES ---
const GPS_UPDATE_INTERVAL = 10 * 60 * 1000; // 10 minutes

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: Array<string>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed', platform: string }>;
  prompt(): Promise<void>;
}

// --- HELPER COMPONENT ---
const RouteWithLayout: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <><Header title={title} />{children}</>
);

function App() {
  // CONTEXT HOOKS
  const { currentUser, loading: authLoading } = useAuth();
  const { loading: dataLoading, users, updateItem, isSyncing } = useData();
  const { isModalOpen, closeModal } = useModal();
  
  // LOCAL UI STATE
  // isSyncing sale de la cola sin conexión (useSyncManager vía DataContext).
  const { isOnline } = useConnectivityStatus();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installBannerOpen, setInstallBannerOpen] = useState(false);

  // Background Sync
  useBackgroundSync();

  // --- GLOBAL EFFECTS ---
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setInstallBannerOpen(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    if (!currentUser || !navigator.geolocation) return;

    const trackLocation = () => {
        try {
          navigator.geolocation.getCurrentPosition(
              async (position) => {
                  const { latitude, longitude } = position.coords;
                  const locationUpdatedAt = new Date().toISOString();
                  if (isOnline) {
                      try {
                          await updateItem('users', currentUser.id, { latitude, longitude, locationUpdatedAt });
                      } catch (e) { console.warn("GPS Sync Error:", e); }
                  }
              },
              () => { },
              { enableHighAccuracy: true }
          );
        } catch {
          // Sin GPS disponible: se reintenta en el siguiente intervalo.
        }
    };

    trackLocation();
    const intervalId = setInterval(trackLocation, GPS_UPDATE_INTERVAL);

    return () => clearInterval(intervalId);
  }, [currentUser, isOnline, updateItem]);
  
  const handleSaveSignature = useCallback(async (signatureDataUrl: string) => {
    if (currentUser) {
      try {
        await updateItem('users', currentUser.id, { signature: signatureDataUrl });
        closeModal();
      } catch (error) {
        console.error("Error al guardar la firma:", error);
      }
    }
  }, [currentUser, updateItem, closeModal]);
  
  if (authLoading || dataLoading) return <LoadingFallback />;

  return (
    <HashRouter>
      <CompanyProvider>
        <AppContent
          isOnline={isOnline}
          isSyncing={isSyncing}
          deferredPrompt={deferredPrompt}
          installBannerOpen={installBannerOpen}
          setInstallBannerOpen={setInstallBannerOpen}
          currentUser={currentUser}
          handleSaveSignature={handleSaveSignature}
          closeModal={closeModal}
          isModalOpen={isModalOpen}
          users={users}
        />
      </CompanyProvider>
    </HashRouter>
  );
};

// --- EXTRAÍDO a componente interno para tener acceso a useCompany ---
function AppContent({
  isOnline,
  isSyncing,
  deferredPrompt,
  installBannerOpen,
  setInstallBannerOpen,
  currentUser,
  handleSaveSignature,
  closeModal,
  isModalOpen,
  users,
}: {
  isOnline: boolean;
  isSyncing: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  installBannerOpen: boolean;
  setInstallBannerOpen: (v: boolean) => void;
  currentUser: any;
  handleSaveSignature: (sig: string) => Promise<void>;
  closeModal: () => void;
  isModalOpen: (key: string) => boolean;
  users: any[];
}) {
  const { company, loading: companyLoading } = useCompany();

  // Apply company theme when it changes
  useEffect(() => {
    if (!company || !company.theme) return;
    applyCompanyTheme(company);
  }, [company]);

  // Send company name to service worker for dynamic push notification title
  useEffect(() => {
    if (!company?.name || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(reg => {
      reg.active?.postMessage({ type: 'SET_COMPANY_NAME', name: company.name });
    }).catch(() => {});
  }, [company?.name]);

  // Empresa suspendida (migración 054): la RLS ya no le da datos; solo el aviso.
  if (currentUser?.companySuspended) return <CompanySuspended />;

  if (companyLoading) return <LoadingFallback />;

  // Reset forzado de contraseña (Fase 2): sin cambio de clave no se usa la app.
  if (currentUser?.mustResetPassword) {
    return <ForcePasswordChange />;
  }

  return (
    <div className="h-[100dvh] bg-surface flex flex-col md:flex-row">

      {!isOnline && <div className="fixed top-0 left-0 right-0 bg-ink text-white z-[100] px-4 py-2 flex items-center justify-center gap-2 text-[11px] font-semibold tracking-wide"><Save size={13} className="text-orange-400" /><span>Modo en caché (sin conexión)</span></div>}
      {isOnline && isSyncing && <div className="fixed top-0 left-0 right-0 bg-blue-600 text-white z-[100] px-4 py-2 flex items-center justify-center gap-2 text-[11px] font-semibold tracking-wide"><RefreshCw size={13} className="animate-spin" /><span>Sincronizando con la nube…</span></div>}
      <InstallPWA deferredPrompt={deferredPrompt} forceShow={installBannerOpen} onDismiss={() => setInstallBannerOpen(false)} />
      <UpdateNotification />

      {!currentUser ? (
        <Routes>
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={<Login />} />
        </Routes>
      ) : (
        <>
          <DesktopSidebar />

          {/* --- MODALS --- */}
          <ChangePasswordModal
              isOpen={isModalOpen('password')}
              onClose={closeModal}
          />
          <SignatureModal
            isOpen={isModalOpen('signature')}
            onClose={closeModal}
            onSave={handleSaveSignature}
            title="Actualizar Firma"
          />
          <TransferModal />
          <ExpenseModal />
          <AnnulmentConfirmModal />

          <div className={`flex-1 flex flex-col min-w-0 transition-all ${!isOnline || isSyncing ? 'pt-8' : ''} overflow-y-auto`}>
            <main className="flex-1 md:pb-0">
              <Suspense fallback={<LoadingFallback />}>
                <Routes>
                  {/* --- ROUTES --- */}
                  <Route path="/" element={
                    currentUser.role === 'super_admin'
                      ? <Navigate to="/admin" replace />
                      : <RouteWithLayout title="Inicio"><Dashboard /></RouteWithLayout>
                  } />
                  <Route path="/tasks" element={<RouteWithLayout title="Tareas"><Tasks /></RouteWithLayout>} />
                  {currentUser && isTabVisible('accounting', currentUser.role, company?.features).visible && (
                      <Route path="/accounting" element={<RouteWithLayout title="Contable"><Accounting /></RouteWithLayout>} />
                  )}
                  {/* /admin: super_admin → panel multi-tenant; admin/developer →
                      self-serve de su propia empresa (Fase 4). */}
                  {currentUser && (currentUser.role === 'super_admin' || hasPermission(currentUser.role, PERMISSIONS.MANAGE_COMPANIES)) && (
                      <>
                          <Route path="/admin" element={<RouteWithLayout title="Panel Admin"><AdminPanel /></RouteWithLayout>} />
                          {currentUser.role === 'super_admin' && (
                              <>
                                  <Route path="/admin/stats" element={<RouteWithLayout title="Estadísticas"><CompanyStats /></RouteWithLayout>} />
                                  <Route path="/admin/support" element={<RouteWithLayout title="Soporte"><SupportAdmin /></RouteWithLayout>} />
                              </>
                          )}
                      </>
                  )}
                  <Route path="/orders" element={<RouteWithLayout title="Órdenes"><OrderList /></RouteWithLayout>} />
                  <Route path="/orders/new" element={<RouteWithLayout title="Nueva Orden"><NewOrder /></RouteWithLayout>} />
                  <Route path="/orders/:id" element={<RouteWithLayout title="Detalle de Orden"><OrderWorkflow /></RouteWithLayout>} />

                  <Route path="/clients" element={<RouteWithLayout title="Clientes"><ClientManager /></RouteWithLayout>} />
                  <Route path="/clients/new" element={<RouteWithLayout title="Nuevo Cliente"><ClientForm /></RouteWithLayout>} />
                  <Route path="/clients/:id" element={<RouteWithLayout title="Detalle de Cliente"><ClientDetail /></RouteWithLayout>} />
                  <Route path="/clients/:id/edit" element={<RouteWithLayout title="Editar Cliente"><ClientForm /></RouteWithLayout>} />

                  <Route path="/equipment" element={<RouteWithLayout title="Máquinas"><EquipmentManager /></RouteWithLayout>} />
                  <Route path="/equipment/new" element={<RouteWithLayout title="Nueva Máquina"><EquipmentForm /></RouteWithLayout>} />
                  <Route path="/equipment/:id" element={<RouteWithLayout title="Detalle de Máquina"><EquipmentDetail /></RouteWithLayout>} />
                  <Route path="/equipment/:id/edit" element={<RouteWithLayout title="Editar Máquina"><EquipmentForm /></RouteWithLayout>} />

                  {currentUser && hasPermission(currentUser.role, PERMISSIONS.VIEW_INVENTORY) && (
                      <>
                          <Route path="/inventory" element={<RouteWithLayout title="Inventario"><InventoryManager /></RouteWithLayout>} />
                          <Route path="/inventory/new" element={<RouteWithLayout title="Nuevo Repuesto"><InventoryForm /></RouteWithLayout>} />
                          <Route path="/inventory/:id" element={<RouteWithLayout title="Detalle de Repuesto"><InventoryDetail /></RouteWithLayout>} />
                          <Route path="/inventory/:id/edit" element={<RouteWithLayout title="Editar Repuesto"><InventoryForm /></RouteWithLayout>} />
                      </>
                  )}

                  {/* Solicitudes del asistente: permiso MANAGE_SERVICE_REQUESTS + features.aiAssistant */}
                  {currentUser && isTabVisible('requests', currentUser.role, company?.features).visible && (
                      <>
                          <Route path="/requests" element={<RouteWithLayout title="Solicitudes"><ServiceRequestInbox /></RouteWithLayout>} />
                          <Route path="/requests/:id" element={<RouteWithLayout title="Solicitud"><ServiceRequestInbox /></RouteWithLayout>} />
                      </>
                  )}

                  {currentUser && hasPermission(currentUser.role, PERMISSIONS.VIEW_REPORTS) && (
                      <Route path="/reports" element={<RouteWithLayout title="Informes"><Reports /></RouteWithLayout>} />
                  )}

                  {currentUser && hasPermission(currentUser.role, PERMISSIONS.VIEW_USERS) && (
                      <>
                          <Route path="/users" element={<RouteWithLayout title="Equipo"><UserManager /></RouteWithLayout>} />
                          <Route path="/users/new" element={<RouteWithLayout title="Nuevo Usuario"><UserForm users={users} /></RouteWithLayout>} />
                          <Route path="/users/:id" element={<RouteWithLayout title="Detalle de Usuario"><UserDetail /></RouteWithLayout>} />
                          <Route path="/users/:id/edit" element={<RouteWithLayout title="Editar Usuario"><UserForm users={users} /></RouteWithLayout>} />
                      </>
                  )}

                  <Route path="/map" element={<RouteWithLayout title="Mapa"><ClientMap /></RouteWithLayout>} />

                  {/* --- DYNAMIC COMPANY TABS --- */}
                  {company.tabs?.filter(t => t.enabled && t.type !== 'built-in').map(tab => (
                    <Route
                      key={tab.id}
                      path={tab.route.replace(/^\//, '')}
                      element={<RouteWithLayout title={tab.label}><CustomPageRenderer tab={tab} /></RouteWithLayout>}
                    />
                  ))}

                  <Route path="*" element={<Navigate to={currentUser.role === 'super_admin' ? '/admin' : '/'} replace />} />
                </Routes>
              </Suspense>
            </main>
          </div>
          <MobileNavigation />
        </>
      )}
    </div>
  );
}

export default App;
