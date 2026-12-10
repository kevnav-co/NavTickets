import React from 'react';
import { AlertTriangle, Shield } from 'lucide-react';
import FormField, { inputClass } from './FormField';

interface Props {
  username: string;
  displayName: string;
  password: string;
  error?: string;
  onUsernameChange: (value: string) => void;
  onDisplayNameChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
}

/** Cuenta del primer administrador, al crear una empresa. */
const InitialAdminSection: React.FC<Props> = ({
  username, displayName, password, error, onUsernameChange, onDisplayNameChange, onPasswordChange,
}) => (
  <section className="bg-raised rounded-2xl shadow-sm border border-line-soft p-5">
    <h2 className="font-bold text-ink mb-1 flex items-center gap-2">
      <Shield size={18} className="text-primary" /> Administrador Inicial
    </h2>
    <p className="text-xs text-ink-faint mb-4">
      Se crean la empresa y la cuenta del primer admin. El login usará usuario{'{dominio}'}
      (ej. {username || 'admin'}@navas.com).
    </p>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <FormField
        label="Usuario"
        htmlFor="admin-username"
        badge="required"
        tipSide="bottom"
        tip="Nombre de usuario con el que el administrador iniciará sesión. Sin espacios; ejemplo: admin. El login se hará como usuario@dominio."
      >
        <input id="admin-username" type="text" autoComplete="off" value={username} onChange={e => onUsernameChange(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ''))} placeholder="Ej: admin" className={inputClass()} />
      </FormField>
      <FormField
        label="Nombre"
        htmlFor="admin-display-name"
        tipSide="bottom"
        tip="Nombre visible del administrador en la app. Si lo dejas vacío se usará 'Administrador'."
      >
        <input id="admin-display-name" type="text" value={displayName} onChange={e => onDisplayNameChange(e.target.value)} placeholder="Ej: Administrador" className={inputClass()} />
      </FormField>
      <FormField
        label="Contraseña (mín. 6)"
        htmlFor="admin-password"
        badge="required"
        tipSide="bottom"
        tip="La contraseña inicial del administrador. Mínimo 6 caracteres. Se usa junto con el usuario para el primer ingreso."
      >
        <input id="admin-password" type="password" autoComplete="new-password" value={password} onChange={e => onPasswordChange(e.target.value)} placeholder="••••••••" className={inputClass()} />
      </FormField>
    </div>
    {error && (
      <div className="mt-3 flex items-center gap-2 text-sm font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
        <AlertTriangle size={16} /> {error}
      </div>
    )}
  </section>
);

export default InitialAdminSection;
