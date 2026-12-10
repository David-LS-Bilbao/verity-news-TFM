export const ADMIN_SECTION_NAMES = ['users', 'plans', 'sources', 'mba', 'system', 'security', 'configuration'] as const;
export type AdminSectionName = 'overview' | typeof ADMIN_SECTION_NAMES[number];
export function isAdminSection(value: string): value is typeof ADMIN_SECTION_NAMES[number] {
  return (ADMIN_SECTION_NAMES as readonly string[]).includes(value);
}
