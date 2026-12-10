import React from 'react';
import { Building2 } from 'lucide-react';
import FormField, { inputClass } from './FormField';

interface Props {
  name: string;
  slug: string;
  nameError?: string;
  slugError?: string;
  nameRef: React.RefObject<HTMLInputElement>;
  onNameChange: (value: string) => void;
  onSlugChange: (value: string) => void;
}

/** Nombre y slug de la empresa (solo super_admin). */
const GeneralInfoSection: React.FC<Props> = ({ name, slug, nameError, slugError, nameRef, onNameChange, onSlugChange }) => (
  <section className="bg-raised rounded-2xl shadow-sm border border-line-soft p-5">
    <h2 className="font-bold text-ink mb-4 flex items-center gap-2">
      <Building2 size={18} className="text-primary" /> Información General
    </h2>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <FormField
        label="Nombre de la Empresa"
        htmlFor="company-name"
        badge="required"
        tip="Nombre comercial de la empresa, tal como lo verán los usuarios al iniciar sesión y en la barra de navegación."
        error={nameError}
      >
        <input id="company-name" ref={nameRef} type="text" value={name} onChange={e => onNameChange(e.target.value)} placeholder="Ej: NavTickets" className={inputClass(!!nameError)} />
      </FormField>
      <FormField
        label="Slug (URL)"
        htmlFor="company-slug"
        badge="auto"
        tip="Identificador único de la empresa para la URL. Opcional: si lo dejas vacío se genera solo a partir del nombre. Solo minúsculas, números y guiones."
        error={slugError}
        hint="Identificador único para la URL. Sin espacios."
      >
        <input id="company-slug" type="text" value={slug} onChange={e => onSlugChange(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))} placeholder="Ej: navtickets" className={inputClass(!!slugError)} />
      </FormField>
    </div>
  </section>
);

export default GeneralInfoSection;
