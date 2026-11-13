import dotenv from 'dotenv';

// Load environment variables FIRST (needed for Sentry DSN)
dotenv.config();

// ✅ CRITICAL: Initialize Sentry BEFORE any other code runs
// This must be done before importing other modules
import { initSentry } from './infrastructure/monitoring/sentry';
initSentry();

import { createServer } from './infrastructure/http/server';
import { DependencyContainer } from './infrastructure/config/dependencies';

import { readRuntimePolicy } from './infrastructure/config/runtime-policy';

const runtimePolicy = readRuntimePolicy();
const PORT = process.env.PORT || 3000;

const app = createServer();

// Initialize services on startup
const container = DependencyContainer.getInstance();

// Initialize pgvector extension
if (runtimePolicy.vectorBootstrapEnabled) container.vectorClient.initCollection()
  .then(() => {
    console.log('✅ pgvector extension initialized');
  })
  .catch((err) => {
    console.warn('⚠️ pgvector initialization failed (search may not work):', err.message);
  });

// Start Quota Reset Jobs (Sprint 14 - Paso 2: Automatización de Reset de Cuotas)
try {
  if (runtimePolicy.backgroundJobsEnabled) container.quotaResetJob.start();
} catch (error) {
  console.error('❌ Failed to start Quota Reset Job:', error);
  // Don't crash the server: quota enforcement can still work manually
}

// Start News Cleanup Job (Sprint 19.5 - Tarea 1: Limpieza Automática)
try {
  if (runtimePolicy.backgroundJobsEnabled) container.cleanupNewsJob.start();
} catch (error) {
  console.error('❌ Failed to start News Cleanup Job:', error);
  // Don't crash the server: cleanup can still work manually
}

app.listen(PORT, () => {
  console.log(`🚀 Verity News API running on http://localhost:${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/health`);
});
