export const ROLES = {
  ADMIN: 'admin',
  MANAGER: 'manager',
  OPERATOR: 'operator',
  FARMER: 'farmer',
};

const ALL_ROLES = [ROLES.ADMIN, ROLES.MANAGER, ROLES.OPERATOR, ROLES.FARMER];

/**
 * Route access map for role-based navigation (UI convenience only).
 * Backend authorization remains the actual security boundary.
 */
export const ROUTE_ROLES = {
  '/dashboard': ALL_ROLES,
  '/': ALL_ROLES,
  '/farmers': [ROLES.ADMIN, ROLES.MANAGER],
  '/villages': [ROLES.ADMIN, ROLES.MANAGER],
  '/equipment': [ROLES.ADMIN, ROLES.MANAGER],
  '/operators': [ROLES.ADMIN, ROLES.MANAGER],
  '/bookings': [ROLES.ADMIN, ROLES.MANAGER, ROLES.OPERATOR, ROLES.FARMER],
  '/schedule': [ROLES.ADMIN, ROLES.MANAGER, ROLES.OPERATOR],
  '/work-tracking': [ROLES.ADMIN, ROLES.MANAGER, ROLES.OPERATOR, ROLES.FARMER],
  '/tool-rentals': [ROLES.ADMIN, ROLES.MANAGER],
  '/maintenance': [ROLES.ADMIN, ROLES.MANAGER],
  '/fuel-records': [ROLES.ADMIN, ROLES.MANAGER],
  '/invoices': [ROLES.ADMIN, ROLES.MANAGER, ROLES.FARMER],
  '/payments': [ROLES.ADMIN, ROLES.MANAGER, ROLES.FARMER],
  '/reports': [ROLES.ADMIN, ROLES.MANAGER],
  '/settings': [ROLES.ADMIN],
};

export function canAccessRoute(role, path) {
  const allowed = ROUTE_ROLES[path];
  if (!allowed) return false;
  return allowed.includes(role);
}
