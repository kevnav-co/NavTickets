import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Save, AlertTriangle } from 'lucide-react';
import { CompanyTheme, CompanyFeatures, CompanyAuth, TabConfig } from '../../types/company';
import { DEFAULT_BUILT_IN_TABS } from '../../types/company';
import * as adminService from '../../services/adminService';
import { useAuth } from '../../context/AuthContext';
import ThemeSection from './company/ThemeSection';
import FeaturesSection from './company/FeaturesSection';
import TabsEditor from './company/TabsEditor';
import GeneralInfoSection from './company/GeneralInfoSection';
import InitialAdminSection from './company/InitialAdminSection';
import AuthSection from './company/AuthSection';
import { notify } from '../../utils/notify';
import { CompanyFormErrors, moveTab as moveTabAt, slugify, themeFieldForImage, validateCompanyForm } from '../../utils/companyForm';

interface CompanyFormProps {
  companyId: string | null;
  onSaved: (message: string) => void;
  onCancel: () => void;
}

const EMPTY_TAB: TabConfig = {
  id: '',
  label: '',
  icon: 'Home',
  route: '',
  type: 'built-in',
  builtInComponent: 'dashboard',
  content: '',
  enabled: true,
  order: 0,
  roles: ['technician', 'supervisor', 'admin'],
  requiresOnline: false,
};

const CompanyForm: React.FC<CompanyFormProps> = ({ companyId, onSaved, onCancel }) => {
  const isEditMode = !!companyId;
  const { currentUser } = useAuth();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  // ─── Form State ───
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [adminUsername, setAdminUsername] = useState('');
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [createdCompanyId, setCreatedCompanyId] = useState<string | null>(null);
  const [theme, setTheme] = useState<CompanyTheme>({
    primaryColor: '#7b1113',
    logoUrl: '',
    iconUrl: '',
  });
  const [features, setFeatures] = useState<CompanyFeatures>({
    accounting: false,
    maps: true,
    aiAssistant: false,
    equipmentManagement: true,
    excelUpload: true,
    cuenti: true,
    clientReminderEmails: false,
  });
  const [auth, setAuth] = useState<CompanyAuth>({
    emailDomain: '@empresa.com',
    allowedRoles: ['technician', 'supervisor', 'admin'],
  });
  const [tabs, setTabs] = useState<TabConfig[]>([]);
  const [loading, setLoading] = useState(isEditMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CompanyFormErrors>({});
  const [uploading, setUploading] = useState<'logo' | 'icon' | 'logoWhite' | 'favicon' | null>(null);

  const nameRef = useRef<HTMLInputElement>(null);

  // Load existing company data
  useEffect(() => {
    if (!companyId) {
      setTabs(DEFAULT_BUILT_IN_TABS.map((t, i) => ({ ...t, id: `tab_${i}`, order: i })));
      setLoading(false);
      return;
    }

    const load = async () => {
      try {
        const company = await adminService.getCompany(companyId);
        if (company) {
          setName(company.name || '');
          setSlug(company.slug || '');
          setTheme(prev => ({ ...prev, ...(company.theme || {}) }));
          setFeatures(prev => ({ ...prev, ...(company.features || {}) }));
          setAuth(prev => ({ ...prev, ...(company.auth || {}) }));
          setTabs(company.tabs?.length ? company.tabs : DEFAULT_BUILT_IN_TABS.map((t, i) => ({ ...t, id: `tab_${i}`, order: i })));
        } else {
          setError('Empresa no encontrada.');
        }
      } catch (err) {
        console.error('[AdminForm] Error loading company:', err);
        setError('Error al cargar datos de la empresa.');
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [companyId]);

  // ─── Tab Management ───
  const addTab = useCallback(() => {
    const newTab: TabConfig = {
      ...EMPTY_TAB,
      id: `tab_${Date.now()}`,
      order: tabs.length,
    };
    setTabs(prev => [...prev, newTab]);
  }, [tabs.length]);

  const removeTab = useCallback((tabId: string) => {
    setTabs(prev => prev.filter(t => t.id !== tabId));
  }, []);

  const moveTab = useCallback((index: number, direction: -1 | 1) => {
    setTabs(prev => moveTabAt(prev, index, direction));
  }, []);

  const updateTab = useCallback((tabId: string, updates: Partial<TabConfig>) => {
    setTabs(prev => prev.map(t => t.id === tabId ? { ...t, ...updates } : t));
  }, []);

  // ─── Image Upload ───
  const handleImageUpload = async (file: File, type: 'logo' | 'icon' | 'logoWhite' | 'favicon') => {
    const targetId = companyId ?? createdCompanyId;
    if (!targetId) {
      notify.error('Guarda la empresa primero antes de subir imágenes.');
      return;
    }
    setUploading(type);
    try {
      const url = await adminService.uploadCompanyImage(file, targetId, type);
      setTheme(prev => ({ ...prev, [themeFieldForImage(type)]: url }));
    } catch (err) {
      console.error(`[AdminForm] Error uploading ${type}:`, err);
      notify.error(`Error al subir la imagen: ${type}`);
    } finally {
      setUploading(null);
    }
  };

  // ─── Slug auto-generation ───
  const handleNameChange = (value: string) => {
    setName(value);
    if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: undefined }));
    if (!isEditMode && !slug) setSlug(slugify(value));
  };

  // ─── Save ───
  const handleSave = async () => {
    const newErrors = validateCompanyForm({ name, isEditMode, adminUsername, adminPassword, tabs });

    if (Object.keys(newErrors).length > 0) {
      setFieldErrors(newErrors);
      notify.error(Object.values(newErrors)[0]);
      if (newErrors.name) nameRef.current?.focus();
      return;
    }

    setFieldErrors({});

    const resolvedSlug = slug.trim().toLowerCase() || slugify(name.trim());
    setSaving(true);
    setError(null);

    try {
      if (!isEditMode) {
        const result = await adminService.bootstrapCompany({
          companyName: name.trim(),
          slug: resolvedSlug,
          username: adminUsername.trim().toLowerCase(),
          password: adminPassword,
          displayName: adminDisplayName.trim() || 'Administrador',
          role: 'admin',
        });
        if (!result.ok || !result.companyId) {
          setError(result.error || 'Error al crear la empresa.');
          return;
        }
        setCreatedCompanyId(result.companyId);

        await adminService.updateCompany(result.companyId, {
          theme,
          features,
          auth,
          tabs: tabs.filter(t => t.label.trim()),
        });

        notify.success(`Empresa creada. El administrador entra con:\n\nUsuario: ${result.email}\nContraseña: (la que definiste)`, 15000);
      } else if (companyId) {
        const companyData = isSuperAdmin
          ? { name: name.trim(), slug: resolvedSlug, theme, features, auth, tabs: tabs.filter(t => t.label.trim()) }
          : { theme, features, tabs: tabs.filter(t => t.label.trim()) };
        await adminService.updateCompany(companyId, companyData);
      }
      onSaved(isEditMode ? 'Empresa actualizada correctamente.' : 'Empresa creada correctamente.');
    } catch (err) {
      console.error('[AdminForm] Error saving company:', err);
      const detail = err instanceof Error ? err.message : 'error desconocido';
      notify.error(`No se pudo guardar la empresa: ${detail}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-sm text-red-700">
          <AlertTriangle size={16} />
          {error}
        </div>
      )}

      {isSuperAdmin && (
        <GeneralInfoSection
          name={name}
          slug={slug}
          nameError={fieldErrors.name}
          slugError={fieldErrors.slug}
          nameRef={nameRef}
          onNameChange={handleNameChange}
          onSlugChange={value => { setSlug(value); if (fieldErrors.slug) setFieldErrors(prev => ({ ...prev, slug: undefined })); }}
        />
      )}

      {!isEditMode && (
        <InitialAdminSection
          username={adminUsername}
          displayName={adminDisplayName}
          password={adminPassword}
          error={fieldErrors.admin}
          onUsernameChange={setAdminUsername}
          onDisplayNameChange={setAdminDisplayName}
          onPasswordChange={setAdminPassword}
        />
      )}

      {/* ─── Theme ─── */}
      <ThemeSection
        theme={theme}
        setTheme={setTheme}
        companyId={companyId}
        createdCompanyId={createdCompanyId}
        uploading={uploading}
        onImageUpload={handleImageUpload}
      />

      {/* ─── Features ─── */}
      <FeaturesSection features={features} setFeatures={setFeatures} />

      {isSuperAdmin && <AuthSection auth={auth} setAuth={setAuth} />}

      {/* ─── Tabs Editor ─── */}
      <TabsEditor
        tabs={tabs}
        addTab={addTab}
        removeTab={removeTab}
        moveTab={moveTab}
        updateTab={updateTab}
        allowedRoles={auth.allowedRoles}
      />

      {/* ─── Action Buttons ─── */}
      <div className="fixed bottom-0 left-0 right-0 bg-raised/90 backdrop-blur-md border-t border-line p-4 z-[60]">
        <div className="max-w-4xl mx-auto flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            className="h-12 px-6 bg-sunken rounded-xl font-bold text-ink-soft hover:bg-line transition-colors disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="h-12 px-6 bg-primary text-white rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:opacity-90 transition-all disabled:opacity-50"
          >
            {saving ? (
              <><div className="animate-spin w-4 h-4 border-2 border-white/30 border-t-white rounded-full" /> Guardando...</>
            ) : (
              <><Save size={18} /> {isEditMode ? 'Actualizar Empresa' : 'Crear Empresa'}</>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CompanyForm;
