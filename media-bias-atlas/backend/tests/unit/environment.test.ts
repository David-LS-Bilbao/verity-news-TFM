import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadEnvironment, resolveEnvironmentPath } from '../../src/infrastructure/config/environment';

const tmpRoot = path.resolve(__dirname, '../../../../tmp');
mkdirSync(tmpRoot, { recursive: true });
const fixtureRoot = mkdtempSync(path.join(tmpRoot, 'b02-env-'));
const backend = path.join(fixtureRoot, 'backend');
const sourceDirectory = path.join(backend, 'src/infrastructure/config');
const compiledDirectory = path.join(backend, 'dist/infrastructure/config');
mkdirSync(sourceDirectory, { recursive: true });
mkdirSync(compiledDirectory, { recursive: true });
writeFileSync(path.join(fixtureRoot, '.env'), 'PORT=9999\n');
writeFileSync(path.join(backend, '.env'), 'PORT=3300\nDATABASE_URL=file_fixture\n');

afterAll(() => {
  const resolved = path.resolve(fixtureRoot);
  if (!resolved.startsWith(tmpRoot + path.sep)) throw new Error('Fixture cleanup outside tmp');
  rmSync(resolved, { recursive: true, force: true });
});

afterEach(() => {
  vi.doUnmock('../../src/infrastructure/config/environment');
  vi.doUnmock('../../src/infrastructure/http/server');
  vi.resetModules();
});

describe('MBA environment loading', () => {
  it('resuelve backend/.env tanto desde src como desde dist sin depender del cwd', () => {
    const expected = path.join(backend, '.env');
    expect(resolveEnvironmentPath(sourceDirectory)).toBe(expected);
    expect(resolveEnvironmentPath(compiledDirectory)).toBe(expected);
  });

  it('lee el archivo del backend y no el de la raíz MBA', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'development' };
    expect(loadEnvironment({ moduleDirectory: sourceDirectory, env }).port).toBe(3300);
    expect(env.DATABASE_URL).toBe('file_fixture');
  });

  it('conserva la prioridad de las variables del proceso', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'development', PORT: '4400', DATABASE_URL: 'process_fixture' };
    expect(loadEnvironment({ moduleDirectory: sourceDirectory, env }).port).toBe(4400);
    expect(env.DATABASE_URL).toBe('process_fixture');
  });

  it('en producción usa solo el entorno del host, sin leer el archivo local', () => {
    const env: NodeJS.ProcessEnv = { NODE_ENV: 'production', PORT: '4200' };
    expect(loadEnvironment({ moduleDirectory: sourceDirectory, env }).port).toBe(4200);
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it('admite archivo ausente y usa 3002 como puerto por defecto', () => {
    const env: NodeJS.ProcessEnv = {};
    expect(loadEnvironment({ moduleDirectory: path.join(fixtureRoot, 'absent/src/infrastructure/config'), env }).port).toBe(3002);
  });

  it.each(['0', '-1', '65536', '3002x', '3.5', 'NaN'])('rechaza PORT inválido (%s)', (port) => {
    expect(() => loadEnvironment({ env: { NODE_ENV: 'production', PORT: port } })).toThrow('PORT');
  });

  it('carga el entorno antes de importar el servidor y sus clientes', async () => {
    const events: string[] = [];
    const listen = vi.fn();
    vi.doMock('../../src/infrastructure/config/environment', () => ({
      loadEnvironment: () => { events.push('environment'); return { port: 3002 }; },
    }));
    vi.doMock('../../src/infrastructure/http/server', () => {
      events.push('server-import');
      return { createServer: () => ({ listen }) };
    });
    await import('../../src/index');
    await vi.waitFor(() => expect(listen).toHaveBeenCalledWith(3002, expect.any(Function)));
    expect(events).toEqual(['environment', 'server-import']);
  });
});
