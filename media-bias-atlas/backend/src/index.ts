import { loadEnvironment } from './infrastructure/config/environment';

async function bootstrap(): Promise<void> {
  const { port } = loadEnvironment();
  // Server dependencies create clients during import, so load configuration first.
  const { createServer } = await import('./infrastructure/http/server');
  const app = createServer();

  app.listen(port, () => {
    console.log(`🚀 Media Bias Atlas API running on http://localhost:${port}`);
    console.log(`📋 Health check: http://localhost:${port}/health`);
  });
}

void bootstrap().catch((error: unknown) => {
  console.error('No se pudo iniciar Media Bias Atlas:', error instanceof Error ? error.message : 'Error desconocido');
  process.exitCode = 1;
});
