import { describe, it, expect, beforeEach } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { notify, MAX_NOTICES, DEFAULT_DURATION, type Notice } from './notify';

beforeEach(() => notify.__reset());

const current = () => {
  let seen: readonly Notice[] = [];
  const off = notify.subscribe((n) => { seen = n; });
  off();
  return seen;
};

describe('notify', () => {
  it('apila avisos con su variante y duración por defecto', () => {
    notify.error('Falló');
    notify.success('Guardado');
    const n = current();
    expect(n.map((x) => [x.variant, x.message, x.duration])).toEqual([
      ['error', 'Falló', DEFAULT_DURATION.error],
      ['success', 'Guardado', DEFAULT_DURATION.success],
    ]);
  });

  it('acepta errores y valores vacíos', () => {
    notify.error(new Error('Sin conexión'));
    notify.error('   ');
    expect(current().map((x) => x.message)).toEqual(['Sin conexión', 'Ocurrió un error.']);
  });

  it('descarta los más antiguos al pasar del máximo', () => {
    for (let i = 1; i <= MAX_NOTICES + 2; i++) notify.info(`Aviso ${i}`);
    const n = current();
    expect(n).toHaveLength(MAX_NOTICES);
    expect(n[n.length - 1].message).toBe(`Aviso ${MAX_NOTICES + 2}`);
  });

  it('cierra un aviso por id y avisa a los suscriptores', () => {
    const calls: number[] = [];
    const off = notify.subscribe((n) => calls.push(n.length));
    const id = notify.success('Hecho', 10_000);
    notify.dismiss(id);
    off();
    expect(calls).toEqual([0, 1, 0]);
  });
});

describe('sin window.alert en la app', () => {
  it('ningún archivo de src usa alert()', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) { walk(p); continue; }
        if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
        const src = readFileSync(p, 'utf8');
        if (/(^|[^.\w])(window\.)?alert\(/m.test(src)) offenders.push(p);
      }
    };
    walk(join(__dirname, '..'));
    expect(offenders).toEqual([]);
  });
});
