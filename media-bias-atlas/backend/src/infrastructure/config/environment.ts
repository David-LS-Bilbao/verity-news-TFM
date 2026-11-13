import { readPricingBootstrapEnabled } from './startup-policy';
import dotenv from 'dotenv';
import path from 'node:path';

export function resolveEnvironmentPath(moduleDirectory: string = __dirname): string {
  // Both src/infrastructure/config and dist/infrastructure/config belong to backend/.
  return path.resolve(moduleDirectory, '../../../.env');
}

export function loadEnvironment(options: {
  moduleDirectory?: string;
  env?: NodeJS.ProcessEnv;
} = {}): { port: number } {
  const env = options.env ?? process.env;

  // Production gets configuration from its host, never from a developer file.
  if (env.NODE_ENV !== 'production') {
    const fileValues: Record<string, string> = {};
    const result = dotenv.config({
      path: resolveEnvironmentPath(options.moduleDirectory),
      processEnv: fileValues,
      override: false,
    });
    if (result.error && (result.error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw new Error('No se pudo cargar el archivo de configuración del backend MBA.');
    }
    for (const [key, value] of Object.entries(fileValues)) {
      if (env[key] === undefined) env[key] = value;
    }
  }

  readPricingBootstrapEnabled(env);

  const rawPort = env.PORT?.trim() || '3002';
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT debe ser un número entero entre 1 y 65535.');
  }
  return { port };
}
