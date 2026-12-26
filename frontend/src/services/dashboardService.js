import { USE_MOCK_DATA } from '../config/appConfig';
import { dashboardMockData } from '../mockData/dashboardData';
import api, { endpoints, unwrapData } from './httpClient';

export const getDashboardData = async (params) => {
  if (USE_MOCK_DATA) {
    return dashboardMockData;
  }

  return unwrapData(await api.get(endpoints.dashboard, { params }));
};

export const dashboardApi = {
  getOwnerDashboard: getDashboardData,
};
