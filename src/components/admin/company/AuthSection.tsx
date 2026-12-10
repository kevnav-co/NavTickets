import React from 'react';
import { Shield } from 'lucide-react';
import { CompanyAuth } from '../../../types/company';
import { ALL_ROLES, ROLE_LABELS } from './TabsEditor';
import { inputClass } from './FormField';

interface Props {
  auth: CompanyAuth;
  setAuth: React.Dispatch<React.SetStateAction<CompanyAuth>>;
}

/** Dominio de correo y roles permitidos de la empresa (solo super_admin). */
const AuthSection: React.FC<Props> = ({ auth, setAuth }) => {
  const toggleRole = (role: string, checked: boolean) =>
    setAuth(prev => ({
      ...prev,
      allowedRoles: checked ? [...prev.allowedRoles, role] : prev.allowedRoles.filter(r => r !== role),
    }));

  return (
    <section className="bg-raised rounded-2xl shadow-sm border border-line-soft p-5">
      <h2 className="font-bold text-ink mb-4 flex items-center gap-2">
        <Shield size={18} className="text-primary" /> Autenticación
      </h2>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="company-email-domain" className="text-xs font-bold text-ink-soft mb-1 block">Dominio de Email</label>
          <input
            id="company-email-domain"
            type="text"
            value={auth.emailDomain}
            onChange={e => setAuth(prev => ({ ...prev, emailDomain: e.target.value }))}
            placeholder="@miempresa.com"
            className={inputClass()}
          />
          <p className="text-[10px] text-ink-faint mt-1">Ej: @navas.com — el login usará username{'{dominio}'}</p>
        </div>
        <fieldset>
          <legend className="text-xs font-bold text-ink-soft mb-1 block">Roles Permitidos</legend>
          <div className="flex flex-wrap gap-2 mt-1">
            {ALL_ROLES.map(role => (
              <label key={role} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line cursor-pointer hover:bg-sunken text-xs font-medium">
                <input type="checkbox" checked={auth.allowedRoles.includes(role)} onChange={e => toggleRole(role, e.target.checked)} className="w-3 h-3 accent-primary" />
                {ROLE_LABELS[role] || role}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
};

export default AuthSection;
