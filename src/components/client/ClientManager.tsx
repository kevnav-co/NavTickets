import React, { useState, useMemo } from 'react';
import { OrderStatus } from '../../types';
import { Search, Building2, UserPlus, Phone, MapPin, LayoutGrid, LayoutList, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useData, useEnsureEquipment } from '../../context/DataContext';
import { useAuth } from '../../context/AuthContext';
import { useCompany } from '../../context/CompanyContext';
import PERMISSIONS, { hasPermission } from '../../permissions';
import { CuentiClientModal } from '../shared/CuentiClientModal';

const ClientCard: React.FC<{ client: any; onClick: () => void }> = React.memo(({ client, onClick }) => (
  <div onClick={onClick} className="bg-raised rounded-lg shadow-sm cursor-pointer h-full relative overflow-hidden active:scale-[0.98] transition-all hover:shadow-md hover:border-red-100 border border-transparent">
    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${client.activeOrdersCount > 0 ? 'bg-green-500' : 'bg-gray-300'}`}></div>
    <div className="p-3 pl-4 flex-grow flex flex-col">
      <div className="flex items-start gap-3 mb-2">
        <div className={`w-7 h-7 rounded-lg flex-shrink-0 flex items-center justify-center ${client.activeOrdersCount > 0 ? 'bg-green-100' : 'bg-sunken'}`}>
          <Building2 className={`${client.activeOrdersCount > 0 ? 'text-green-600' : 'text-ink-soft'}`} size={16} />
        </div>
        <div className="flex-1">
          <h3 className="font-bold text-sm text-ink uppercase leading-snug">{client.name}</h3>
          <p className="text-xs text-ink-soft font-mono">{client.identification || 'Sin ID'}</p>
        </div>
      </div>
      <div className="pl-10 text-xs text-ink-soft space-y-1 mb-2">
        {client.contact && (
          <div className="flex items-center gap-2">
            <Phone size={11} className="text-ink-faint" />
            <span>{client.contact}</span>
          </div>
        )}
        {client.address && (
          <div className="flex items-center gap-2">
            <MapPin size={11} className="text-ink-faint" />
            <span className="leading-snug truncate">{client.address}</span>
          </div>
        )}
      </div>
      <div className="border-t border-line-soft mt-auto pt-2 flex justify-between items-center">
        <span className="text-[10px] font-bold uppercase text-ink-faint">Máquinas</span>
        <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${client.equipmentCount > 0 ? 'bg-blue-100 text-blue-800' : 'bg-sunken text-ink'}`}>
          {client.equipmentCount}
        </span>
      </div>
    </div>
  </div>
));

const ClientCardList: React.FC<{ client: any; onClick: () => void }> = React.memo(({ client, onClick }) => (
  <div onClick={onClick} className="bg-raised rounded-lg shadow-sm cursor-pointer h-full relative overflow-hidden active:scale-[0.98] transition-all hover:shadow-md hover:border-red-100 border border-transparent p-4 pl-5 flex items-center gap-4">
    <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${client.activeOrdersCount > 0 ? 'bg-green-500' : 'bg-gray-300'}`}></div>
    <div className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center ${client.activeOrdersCount > 0 ? 'bg-green-100' : 'bg-sunken'}`}>
      <Building2 className={`${client.activeOrdersCount > 0 ? 'text-green-600' : 'text-ink-soft'}`} size={18} />
    </div>
    <div className="flex-1 min-w-0">
      <h3 className="font-bold text-base text-ink uppercase leading-snug truncate">{client.name}</h3>
      <p className="text-sm text-ink-soft font-mono">{client.identification || 'Sin ID'}</p>
    </div>
    <div className="flex items-center gap-2 text-sm text-ink-soft shrink-0">
      {client.contact && <span className="flex items-center gap-1"><Phone size={14} className="text-ink-faint" />{client.contact}</span>}
    </div>
    <div className={`text-xs font-bold px-2 py-0.5 rounded-full ${client.equipmentCount > 0 ? 'bg-blue-100 text-blue-800' : 'bg-sunken text-ink'}`}>
      {client.equipmentCount} Máq.
    </div>
  </div>
));

const ClientManager: React.FC = () => {
  const navigate = useNavigate();
  const { clients, orders, equipment } = useData();
  useEnsureEquipment();
  const { currentUser } = useAuth();
  const { company } = useCompany();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'active' | 'inactive'>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isCuentiModalOpen, setIsCuentiModalOpen] = useState(false);

  const canCreate = useMemo(() => hasPermission(currentUser?.role, PERMISSIONS.CREATE_CLIENT), [currentUser]);
  const canImportFromCuenti = useMemo(() =>
    (currentUser?.role && ['developer', 'admin'].includes(currentUser.role)) &&
    company?.features?.cuenti !== false, // flag por empresa (default ON; super_admin lo apaga)
  [currentUser, company]);

  const processedClients = useMemo(() => {
    let enrichedClients = clients.map(client => ({
      ...client,
      activeOrdersCount: orders.filter(o => o.clientId === client.id && o.status !== OrderStatus.CLOSED).length,
      equipmentCount: equipment.filter(e => e.clientId === client.id).length,
    }));
    if (searchTerm) {
      const q = searchTerm.toLowerCase();
      enrichedClients = enrichedClients.filter(c =>
          c.name?.toLowerCase().includes(q) ||
          c.identification?.toLowerCase().includes(q) ||
          c.contact?.toLowerCase().includes(q)
      );
    }
    if (filterType !== 'all') {
      enrichedClients = enrichedClients.filter(client => filterType === 'active' ? client.activeOrdersCount > 0 : client.activeOrdersCount === 0);
    }
    enrichedClients.sort((a, b) => {
      if (a.activeOrdersCount !== b.activeOrdersCount) return b.activeOrdersCount - a.activeOrdersCount;
      if (a.equipmentCount !== b.equipmentCount) return b.equipmentCount - a.equipmentCount;
      return a.name.localeCompare(b.name);
    });
    return enrichedClients;
  }, [clients, orders, equipment, searchTerm, filterType]);

  return (
    <>
      <CuentiClientModal 
        isOpen={isCuentiModalOpen}
        onClose={() => setIsCuentiModalOpen(false)}
        existingClients={clients}
      />
      
      <div className="w-full h-full max-w-7xl mx-auto">
        <div className="sticky top-0 z-10 bg-sunken/95 backdrop-blur-sm pt-4 pb-3 px-4 md:px-6">
          <div className="flex flex-wrap gap-2 mb-3">
            <div className="relative flex-1 min-w-[200px]">
              <span className="absolute inset-y-0 left-0 flex items-center pl-4"><Search className="text-ink-faint" size={18} /></span>
              <input 
                type="text" 
                placeholder="Buscar clientes..." 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-11 bg-raised border border-line rounded-lg pl-10 pr-4 text-sm focus:outline-none"
              />
            </div>
            <button
              onClick={() => setViewMode(viewMode === 'list' ? 'grid' : 'list')}
              className="h-11 w-11 flex-shrink-0 bg-raised border border-line rounded-lg text-ink-faint hover:text-ink-soft hover:bg-sunken flex items-center justify-center transition-colors"
              title={viewMode === 'list' ? "Cuadrícula" : "Lista"}
            >
              {viewMode === 'list' ? <LayoutGrid size={18} /> : <LayoutList size={18} />}
            </button>
            {canImportFromCuenti && (
              <button
                onClick={() => setIsCuentiModalOpen(true)}
                className="flex-shrink-0 h-11 px-3.5 bg-raised border border-line text-ink-soft rounded-lg flex items-center justify-center gap-2 font-medium text-sm hover:bg-sunken transition-colors"
                title="Importar desde Cuenti"
              >
                <RefreshCw size={16} />
                <span className="hidden sm:inline">Cuenti</span>
              </button>
            )}
            {canCreate && (
              <button
                onClick={() => navigate('/clients/new')}
                className="flex-shrink-0 h-11 px-4 bg-primary text-white rounded-lg flex items-center justify-center gap-2 font-semibold text-sm hover:bg-primary-dark transition-colors"
              >
                <UserPlus size={17} />
                <span className="hidden sm:inline">Añadir cliente</span>
              </button>
            )}
          </div>
          <div className="flex gap-1 bg-sunken border border-line-soft p-1 rounded-lg">
            <button onClick={() => setFilterType('all')} className={`flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${filterType === 'all' ? 'bg-raised text-primary shadow-xs' : 'text-ink-faint hover:text-ink-soft'}`}>
              Todos
            </button>
            <button onClick={() => setFilterType('active')} className={`flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${filterType === 'active' ? 'bg-raised text-emerald-600 shadow-xs' : 'text-ink-faint hover:text-ink-soft'}`}>
              Con servicio
            </button>
            <button onClick={() => setFilterType('inactive')} className={`flex-1 py-1.5 text-[11px] font-semibold rounded-md transition-colors ${filterType === 'inactive' ? 'bg-raised text-ink shadow-xs' : 'text-ink-faint hover:text-ink-soft'}`}>
              Sin servicio
            </button>
          </div>
        </div>

        <div className="p-4 md:p-6 pt-3 pb-24">
          <div className="flex justify-between items-center mb-4">
            <h2 className="font-bold">Lista de Clientes</h2>
            <span className="text-xs font-bold bg-sunken px-2 py-1 rounded-lg">{processedClients.length}</span>
          </div>
          {processedClients.length === 0 ? (
            <div className="text-center py-16 text-ink-faint"><Search size={32} className="mx-auto mb-2"/><p className="font-medium">No se encontraron clientes.</p></div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {processedClients.map(client => (
                <ClientCard key={client.id} client={client} onClick={() => navigate(`/clients/${client.id}`)} />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {processedClients.map(client => (
                <ClientCardList key={client.id} client={client} onClick={() => navigate(`/clients/${client.id}`)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ClientManager;
