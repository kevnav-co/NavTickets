import { TabConfig } from '../types/company';
import { safeUrl } from './html';

/** Slug de URL a partir de un nombre: minúsculas, números y guiones. */
export const slugify = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export interface CompanyFormErrors {
  name?: string;
  slug?: string;
  admin?: string;
  tabs?: string;
}

/**
 * Valida el formulario de empresa. Al crearla exige el administrador inicial; las pestañas
 * iframe o externas deben usar https (el trigger `validate_company_tab_urls` también lo exige).
 */
export const validateCompanyForm = (input: {
  name: string;
  isEditMode: boolean;
  adminUsername: string;
  adminPassword: string;
  tabs: TabConfig[];
}): CompanyFormErrors => {
  const errors: CompanyFormErrors = {};
  if (!input.name.trim()) errors.name = 'El nombre de la empresa es obligatorio.';
  if (!input.isEditMode && (!input.adminUsername.trim() || input.adminPassword.length < 6)) {
    errors.admin = 'Crea el administrador inicial: usuario y contraseña (mínimo 6 caracteres).';
  }
  const badTab = input.tabs.find(t => (t.type === 'iframe' || t.type === 'external') && !safeUrl(t.content || '', ['https:']));
  if (badTab) errors.tabs = `La pestaña "${badTab.label || badTab.id}" debe usar una URL https:// válida.`;
  return errors;
};

/** Mueve una pestaña una posición y renumera `order`. Fuera de rango, no cambia nada. */
export const moveTab = (tabs: TabConfig[], index: number, direction: -1 | 1): TabConfig[] => {
  const target = index + direction;
  if (target < 0 || target >= tabs.length) return tabs;
  const updated = [...tabs];
  [updated[index], updated[target]] = [updated[target], updated[index]];
  return updated.map((t, i) => ({ ...t, order: i }));
};

/** Campo del tema que guarda cada imagen de la empresa. */
export const themeFieldForImage = (type: 'logo' | 'icon' | 'logoWhite' | 'favicon') =>
  ({ logo: 'logoUrl', icon: 'iconUrl', logoWhite: 'logoWhiteUrl', favicon: 'faviconUrl' } as const)[type];
