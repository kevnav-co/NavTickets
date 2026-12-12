import { describe, it, expect, beforeEach } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { confirmDialog, dialogStore, promptDialog, type DialogRequest } from './dialog';

beforeEach(() => dialogStore.__reset());

const current = () => {
  let seen: DialogRequest | null = null;
  const off = dialogStore.subscribe((r) => { seen = r; });
  off();
  return seen as DialogRequest | null;
};

describe('dialog', () => {
  it('confirm resuelve true al aceptar y false al cancelar', async () => {
    const a = confirmDialog({ message: '¿Eliminar?', danger: true });
    const reqA = current()!;
    expect(reqA.kind).toBe('confirm');
    dialogStore.answer(reqA.id, true);
    await expect(a).resolves.toBe(true);

    const b = confirmDialog('¿Seguro?');
    dialogStore.answer(current()!.id, false);
    await expect(b).resolves.toBe(false);
  });

  it('prompt devuelve el texto sin espacios o null si se cancela', async () => {
    const a = promptDialog({ title: 'Renombrar', initialValue: 'Viejo' });
    dialogStore.answer(current()!.id, '  Nuevo  ');
    await expect(a).resolves.toBe('Nuevo');
    const b = promptDialog({ title: 'Renombrar' });
    dialogStore.answer(current()!.id, null);
    await expect(b).resolves.toBeNull();
  });

  it('muestra los diálogos de uno en uno, en orden', async () => {
    const a = confirmDialog('Primero');
    const b = confirmDialog('Segundo');
    expect((current()!.options as { message: string }).message).toBe('Primero');
    dialogStore.answer(current()!.id, true);
    expect((current()!.options as { message: string }).message).toBe('Segundo');
    dialogStore.answer(current()!.id, false);
    await expect(Promise.all([a, b])).resolves.toEqual([true, false]);
    expect(current()).toBeNull();
  });
});

describe('sin diálogos del navegador en la app', () => {
  it('ningún archivo de src usa confirm() ni prompt() del navegador', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        const src = readFileSync(p, 'utf8');
        if (/(^|[^.\w])(window\.)?(confirm|prompt)\(\s*[^)\s]/m.test(src)) offenders.push(p);
      }
    };
    walk(join(__dirname, '..'));
    expect(offenders).toEqual([]);
  });
});
