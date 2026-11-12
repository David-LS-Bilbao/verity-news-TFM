import guard from '../../../../tests/harness/database-guard.cjs';

// Runs before importing test modules that create Prisma clients.
process.env.DATABASE_URL = guard.requireIntegrationDatabase({ module: 'mba', env: process.env });
