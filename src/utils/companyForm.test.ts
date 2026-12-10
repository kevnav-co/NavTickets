import { describe, it, expect } from 'vitest';
import { TabConfig } from '../types/company';
import { moveTab, slugify, themeFieldForImage, validateCompanyForm } from './companyForm';

const tab = (id: string, extra: Partial<TabConfig> = {}): TabConfig => ({
  id, label: id, icon: 'Home', route: '', type: 'built-in', builtInComponent: 'dashboard',
  content: '', enabled: true, order: 0, roles: ['admin'], requiresOnline: false, ...extra,
});

describe('slugify', () => {
  it('deja minúsculas, números y guiones', () => {
    expect(slugify('Hoteles Caribe S.A.S.')).toBe('hoteles-caribe-s-a-s');
    expect(slugify('  --Plásticos del Sur-- ')).toBe('pl-sticos-del-sur');
  });
});

describe('validateCompanyForm', () => {
  const base = { name: 'Empresa', isEditMode: true, adminUsername: '', adminPassword: '', tabs: [] };

  it('exige nombre', () => {
    expect(validateCompanyForm({ ...base, name: '  ' }).name).toBeDefined();
    expect(validateCompanyForm(base)).toEqual({});
  });

  it('al crear exige usuario y contraseña de al menos 6 caracteres', () => {
    expect(validateCompanyForm({ ...base, isEditMode: false, adminUsername: 'admin', adminPassword: '12345' }).admin).toBeDefined();
    expect(validateCompanyForm({ ...base, isEditMode: false, adminUsername: 'admin', adminPassword: '123456' }).admin).toBeUndefined();
  });

  it('rechaza pestañas iframe o externas sin https', () => {
    const errors = validateCompanyForm({ ...base, tabs: [tab('ok', { type: 'iframe', content: 'https://x.com' }), tab('Mala', { type: 'external', content: 'http://x.com' })] });
    expect(errors.tabs).toContain('"Mala"');
    expect(validateCompanyForm({ ...base, tabs: [tab('js', { type: 'iframe', content: 'javascript:alert(1)' })] }).tabs).toBeDefined();
  });
});

describe('moveTab', () => {
  const tabs = [tab('a'), tab('b'), tab('c')];

  it('intercambia y renumera', () => {
    expect(moveTab(tabs, 0, 1).map(t => [t.id, t.order])).toEqual([['b', 0], ['a', 1], ['c', 2]]);
  });

  it('fuera de rango no cambia nada', () => {
    expect(moveTab(tabs, 0, -1)).toBe(tabs);
    expect(moveTab(tabs, 2, 1)).toBe(tabs);
  });
});

it('themeFieldForImage', () => {
  expect(themeFieldForImage('logoWhite')).toBe('logoWhiteUrl');
  expect(themeFieldForImage('favicon')).toBe('faviconUrl');
});
