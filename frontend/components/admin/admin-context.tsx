'use client';

import { createContext, useContext } from 'react';
import type { AdminDashboard, AdminEnvelope } from '@/lib/admin/types';

export interface AdminAreaAccess { allowed: boolean; uid?: string }
export const AdminAreaContext = createContext<AdminAreaAccess>({ allowed: false });
export const useAdminArea = () => useContext(AdminAreaContext);

export interface AdminReadState<T> {
  data: AdminEnvelope<T> | null;
  loading: boolean;
  error: string | null;
  status?: number;
  reload: () => void;
}
export const AdminDashboardContext = createContext<AdminReadState<AdminDashboard> | null>(null);
export function useAdminDashboard() {
  const state = useContext(AdminDashboardContext);
  if (!state) throw new Error('Administrative dashboard provider required');
  return state;
}
