// Central service barrel file.
// All mock/real data switching happens inside individual service files
// based on USE_MOCK_DATA from src/config/appConfig.js.

export {
  default,
  API_BASE_URL,
  endpoints,
  setUnauthorizedHandler,
  tokenStorage,
  unwrapData,
  unwrapList,
} from './httpClient';

export { authApi } from './authService';
export { dashboardApi, getDashboardData } from './dashboardService';
export { farmersApi, villagesApi, fieldsApi, groupsApi } from './farmerService';
export {
  equipmentApi,
  operatorsApi,
  maintenanceApi,
  sparePartsApi,
} from './equipmentService';
export {
  bookingsApi,
  schedulingApi,
  rainfallApi,
  workTrackingApi,
  toolRentalsApi,
  fuelRecordsApi,
} from './bookingService';
export {
  billingApi,
  paymentsApi,
  wagesApi,
  subsidiesApi,
  emisApi,
  notificationsApi,
  settingsApi,
  voiceCallApi,
} from './financeService';
export { reportsApi } from './reportsService';
export { aiApi } from './aiService';
