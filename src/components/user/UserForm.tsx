
import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { User } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { authAccessToken } from '../../services/supabase';
import { useValidatedActions } from '../../hooks/useValidatedActions';
import * as adminService from '../../services/adminService';
import { UserSchema } from '../../schemas/user.schema';
import PERMISSIONS, { hasPermission, ROLES } from '../../permissions';
import SignatureField from '../ui/SignatureField';
import {
  ChevronLeft, Save, AtSign, Shield, HardHat, Lock, IdCard, Mail,
  User as UserIcon, UserPlus, Loader2, MapPin, Eye, EyeOff
} from 'lucide-react';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { notify } from '../../utils/notify';

interface Props {
  users: User[];
}

const initialFormData: Partial<User> = {
  name: '',
  role: 'technician',
  username: '',
  email: '',
  password: '',
  identification: '',
  latitude: 0,
  longitude: 0,
  signature: undefined
};

const UserForm: React.FC<Props> = ({ users }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { updateValidated } = useValidatedActions();
  const { currentUser } = useAuth();
  const isEditMode = !!id;

  const localStorageKey = isEditMode ? `user-form-${id}` : 'new-user-form';
  const [formData, setFormData] = useLocalStorage<Partial<User>>(localStorageKey, initialFormData);
  const [validationErrors, setValidationErrors] = useState<{ [key: string]: string }>({});

  const [gpsStatus, setGpsStatus] = useState<'locating' | 'found' | 'error' | 'idle'>('idle');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const availableRoles = Object.values(ROLES).filter(role => role !== ROLES.DEVELOPER);

  useEffect(() => {
    if (isEditMode) {
      const userToEdit = users.find(u => u.id === id);
      if (userToEdit && JSON.stringify(formData) === JSON.stringify(initialFormData)) {
        setFormData({ ...userToEdit, password: '' });
      }
    } else {
      setGpsStatus('locating');
      if ("geolocation" in navigator) {
        try {
          navigator.geolocation.getCurrentPosition(
            (position) => {
              setFormData(prev => ({ ...prev, latitude: position.coords.latitude, longitude: position.coords.longitude }));
              setGpsStatus('found');
            },
            (error) => {
              setGpsStatus('error');
              console.warn(`Geolocation Error: ${error.message}`);
            },
            { enableHighAccuracy: true, timeout: 5000 }
          );
        } catch (error) {
          setGpsStatus('error');
          console.warn('Geolocation failed due to permissions policy.');
        }
      } else {
        setGpsStatus('error');
      }
    }
  }, [id, users, isEditMode, setFormData, formData]);

  useEffect(() => {
    if (!isEditMode && formData.name) {
       const cleanName = formData.name.trim().toLowerCase();
       const parts = cleanName.split(/\s+/);
       if (parts.length > 0) {
         let generated = parts[0];
         if (parts.length >= 2 && parts[1]) {
            generated = `${parts[0].charAt(0)}${parts[1]}`;
         }
         setFormData(prev => ({...prev, username: generated}));
       }
    }
  }, [formData.name, isEditMode, setFormData]);
  
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));

    if (validationErrors[name]) {
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  const validateForm = (): boolean => {
    const errors: { [key: string]: string } = {};
    const userToCheckId = isEditMode ? id : '';

    if (!formData.name?.trim()) {
        errors.name = 'El nombre completo es obligatorio.';
    }
    if (!formData.username?.trim()) {
        errors.username = 'El nombre de usuario es obligatorio.';
    } else if (users.some(user => user.username === formData.username && user.id !== userToCheckId)) {
        errors.username = 'Este nombre de usuario ya está en uso.';
    }

    if (formData.email && formData.email.trim() && !/\S+@\S+\.\S+/.test(formData.email.trim())) {
        errors.email = 'Ingresa un correo electrónico válido.';
    }

    if (!formData.identification?.trim()) {
        errors.identification = 'La identificación es obligatoria.';
    } else if (users.some(user => user.identification === formData.identification && user.id !== userToCheckId)) {
        errors.identification = 'Esta identificación ya está registrada.';
    }

    if (!isEditMode && !formData.password?.trim()) {
        errors.password = 'La contraseña es obligatoria para nuevos usuarios.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);

    if (!validateForm()) {
      setIsLoading(false);
      return;
    }

    const permissionNeeded = isEditMode ? PERMISSIONS.UPDATE_USER : PERMISSIONS.CREATE_USER;
    if (!currentUser || !hasPermission(currentUser.role, permissionNeeded)) {
        notify.error('No tienes permiso para realizar esta acción.');
        setIsLoading(false);
        return;
    }
    
    try {
        if (isEditMode) {
            if (!id) {
                setIsLoading(false);
                return;
            }

            if (formData.password && formData.password.trim() !== '') {
                try {
                    // Edge Function de Supabase Auth: reset de admin. Manda el
                    // access_token de sesión (identifica quién pide el reset).
                    const token = await authAccessToken();
                    if (!token) throw new Error('Sin sesión activa.');

                    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/update-user-password`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`,
                        },
                        body: JSON.stringify({ userId: id, newPassword: formData.password }),
                    });

                    if (!response.ok) {
                        const errorData = await response.json();
                        throw new Error(errorData.error || `HTTP ${response.status}`);
                    }
                } catch (error: any) {
                    console.error("Error updating password:", error);
                    notify.error(`Error al actualizar la contraseña: ${error.message}`);
                    setIsLoading(false);
                    return;
                }
            }

            const { password, ...restOfData } = formData;
            await updateValidated('users', id, restOfData, UserSchema);
            notify.success('Usuario actualizado con éxito');
            window.localStorage.removeItem(localStorageKey);
            navigate(`/users/${id}`);

        } else {
            const { id: formId, password: _pw, ...restOfData } = formData;
            // Crear a través de la Edge Function create-user: crea la cuenta de
            // Supabase Auth + la fila `users` vinculada (supabase_auth_id), para
            // que el usuario SÍ pueda iniciar sesión. Un INSERT directo en
            // `users` no basta (la app loguea contra auth.users).
            await adminService.adminCreateUser({
                ...restOfData,
                companyId: currentUser?.companyId as string,
                password: formData.password,
                latitude: formData.latitude !== 0 ? formData.latitude : undefined,
                longitude: formData.longitude !== 0 ? formData.longitude : undefined,
                locationUpdatedAt: new Date().toISOString()
            });
            notify.success('Usuario registrado con éxito');
            window.localStorage.removeItem(localStorageKey);
            navigate('/users');
        }
    } catch (error) {
        console.error("Error saving user:", error);
        notify.error("No se pudo guardar el usuario. Por favor, intente de nuevo.");
    } finally {
        setIsLoading(false);
    }
  };

  const GpsIndicator = () => {
    if (isEditMode) return null;
    return (
        <div className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wide flex items-center gap-1 ${gpsStatus === 'locating' ? 'bg-yellow-50 text-yellow-600' : gpsStatus === 'found' ? 'bg-green-50 text-green-600' : 'bg-sunken text-ink-faint'}`}>
            {gpsStatus === 'locating' && <Loader2 size={10} className="animate-spin" />}
            {gpsStatus === 'found' && <MapPin size={10} />}
            {gpsStatus === 'locating' ? 'OBTENIENDO GPS...' : gpsStatus === 'found' ? 'UBICACIÓN LISTA' : 'SIN GPS'}
        </div>
    );
  }

  return (
    <>
    <div className="bg-raised min-h-screen pb-32">
      <header className="px-4 py-3 flex items-center gap-2 sticky top-0 bg-raised border-b border-line-soft z-10">
        <button onClick={() => navigate(-1)} className="p-1 -ml-1 hover:bg-sunken rounded-full transition-colors"><ChevronLeft size={22} /></button>
        <h1 className="text-lg font-bold text-ink tracking-tight">{isEditMode ? 'Editar Usuario' : 'Nuevo Usuario'}</h1>
      </header>

      <form onSubmit={handleSubmit} className="p-5 space-y-6 max-w-sm mx-auto">
        <div className="flex flex-col items-center mb-6 pt-4">
          <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center text-primary mb-3 shadow-inner">
            {isEditMode ? <UserIcon size={40} /> : <UserPlus size={40} />}
          </div>
          { !isEditMode ? <GpsIndicator /> : <p className="text-[10px] text-ink-faint font-black uppercase tracking-[0.2em]">Modificar Perfil</p> }
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Nombre Completo</label>
            <input type="text" name="name" placeholder="Ej: Nombre Completo" value={formData.name || ''} onChange={handleInputChange} className={`w-full bg-sunken border ${validationErrors.name ? 'border-red-500' : 'border-line'} rounded-xl py-3 px-4 focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium transition-all`} />
            {validationErrors.name && <p className="text-xs text-red-600 mt-1 ml-1">{validationErrors.name}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Identificación</label>
            <div className="relative flex items-center">
              <div className="absolute left-0 pl-4 pointer-events-none">
                <IdCard size={18} className="text-ink-faint" />
              </div>
              <input type="text" name="identification" placeholder="CC o NIT" value={formData.identification || ''} onChange={handleInputChange} className={`w-full bg-sunken border ${validationErrors.identification ? 'border-red-500' : 'border-line'} rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium transition-all`} />
            </div>
            {validationErrors.identification && <p className="text-xs text-red-600 mt-1 ml-1">{validationErrors.identification}</p>}
          </div>

          {currentUser && hasPermission(currentUser.role, PERMISSIONS.UPDATE_USER_ROLE) && (
            <div>
              <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Rol Operativo</label>
              <div className="grid grid-cols-2 gap-3">
                {availableRoles.map(role => (
                  <button 
                    type="button" 
                    key={role as React.Key}
                    onClick={() => setFormData({...formData, role: role as User['role']})}
                    className={`flex items-center justify-center gap-2 py-3 rounded-xl border-2 transition-all font-bold text-sm capitalize ${formData.role === role ? 'border-primary bg-red-50 text-primary' : 'border-line bg-sunken text-ink-soft'}`}>
                      {role === 'technician' ? <HardHat size={16} /> : <Shield size={16} />} 
                      {role as React.ReactNode}
                  </button>
                ))}
              </div>
            </div>
          )}

          {currentUser && hasPermission(currentUser.role, PERMISSIONS.UPDATE_USER_SIGNATURE) && (
            <SignatureField 
              title="Firma Digital"
              savedSignature={formData.signature || null} 
              onSave={(newSignature) => setFormData(prev => ({ ...prev, signature: newSignature || undefined }))}
            />
          )}

          <div>
            <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Usuario de Sistema</label>
            <div className="relative flex items-center">
                <div className="absolute left-0 pl-4 pointer-events-none">
                    <AtSign size={18} className="text-ink-faint" />
                </div>
              <input type="text" name="username" value={formData.username || ''} onChange={handleInputChange} className={`w-full bg-sunken border ${validationErrors.username ? 'border-red-500' : 'border-line'} rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium transition-all`} />
            </div>
            {validationErrors.username && <p className="text-xs text-red-600 mt-1 ml-1">{validationErrors.username}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Correo de Recuperación</label>
            <div className="relative flex items-center">
                <div className="absolute left-0 pl-4 pointer-events-none">
                    <Mail size={18} className="text-ink-faint" />
                </div>
              <input type="email" name="email" placeholder="correo@ejemplo.com" value={formData.email || ''} onChange={handleInputChange} className={`w-full bg-sunken border ${validationErrors.email ? 'border-red-500' : 'border-line'} rounded-xl py-3 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium transition-all`} />
            </div>
            <p className="text-[10px] text-ink-faint mt-1 ml-1">Se usa para recuperar tu contraseña si la olvidas. Opcional.</p>
            {validationErrors.email && <p className="text-xs text-red-600 mt-1 ml-1">{validationErrors.email}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-soft mb-2 ml-1">Contraseña</label>
            <div className="relative flex items-center">
                <div className="absolute left-0 pl-4 pointer-events-none">
                    <Lock size={18} className="text-ink-faint" />
                </div>
              <input type={showPassword ? "text" : "password"} name="password" placeholder={isEditMode ? "Dejar en blanco para no cambiar" : "••••••••"} value={formData.password || ''} onChange={handleInputChange} className={`w-full bg-sunken border ${validationErrors.password ? 'border-red-500' : 'border-line'} rounded-xl py-3 pl-12 pr-12 focus:outline-none focus:ring-2 focus:ring-primary/20 text-sm font-medium transition-all`} />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-0 pr-4 text-ink-faint hover:text-ink-soft transition-colors">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {validationErrors.password && <p className="text-xs text-red-600 mt-1 ml-1">{validationErrors.password}</p>}
          </div>
        </div>

       <button type="submit" disabled={isLoading} className="w-full bg-primary text-white py-5 rounded-[1.5rem] font-black text-sm uppercase tracking-[0.2em] shadow-2xl shadow-red-900/30 active:scale-[0.98] transition-all disabled:opacity-60 mt-4 flex items-center justify-center gap-3 group">
          {isLoading ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>{isEditMode ? 'Guardando...' : 'Registrando...'}</span>
            </> 
          ) : (
            <>
              {isEditMode ? <Save size={18} /> : <UserPlus size={18} />}
              {isEditMode ? 'Guardar Cambios' : 'Registrar Usuario'}
            </>
          )}
        </button>
      </form>
    </div>
    </>
  );
};

export default UserForm;
