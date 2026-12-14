'use client';
import { useAdminRead } from './useAdminRead';
import type { AdminAuthority } from '@/lib/admin/access-types';
/** The server remains the authority. Missing or unavailable permissions never enable writes. */
export function useAdminAuthority() { return useAdminRead<AdminAuthority>('/api/internal/admin/authority'); }