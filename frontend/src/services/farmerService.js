import { USE_MOCK_DATA } from '../config/appConfig';
import {
  farmersMockData,
  fieldsMockData,
  villagesMockData,
} from '../mockData/farmerData';
import api, { endpoints, unwrapData, unwrapList } from './httpClient';

// In-memory copies so mock add/edit actions update the UI during demos
let mockFarmers = [...farmersMockData];
let mockVillages = [...villagesMockData];

export const farmersApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockFarmers];
    }
    return unwrapList(await api.get(endpoints.farmers, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockFarmers.find((f) => String(f.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.farmers}/${id}`));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const village = mockVillages.find((v) => String(v.id) === String(payload.village_id));
      const newFarmer = {
        id: Date.now(),
        ...payload,
        village_name: village?.name || '—',
      };
      mockFarmers = [newFarmer, ...mockFarmers];
      return newFarmer;
    }
    return unwrapData(await api.post(endpoints.farmers, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      const village = mockVillages.find((v) => String(v.id) === String(payload.village_id));
      mockFarmers = mockFarmers.map((f) =>
        String(f.id) === String(id)
          ? { ...f, ...payload, village_name: village?.name || f.village_name }
          : f
      );
      return mockFarmers.find((f) => String(f.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.farmers}/${id}`, payload));
  },
};

export const villagesApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockVillages];
    }
    return unwrapList(await api.get(endpoints.villages, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockVillages.find((v) => String(v.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.villages}/${id}`));
  },

  getFarmers: async (id) => {
    if (USE_MOCK_DATA) {
      return mockFarmers.filter((f) => String(f.village_id) === String(id));
    }
    return unwrapList(await api.get(`${endpoints.villages}/${id}/farmers`));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const newVillage = { id: Date.now(), farmer_count: 0, ...payload };
      mockVillages = [newVillage, ...mockVillages];
      return newVillage;
    }
    return unwrapData(await api.post(endpoints.villages, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockVillages = mockVillages.map((v) =>
        String(v.id) === String(id) ? { ...v, ...payload } : v
      );
      return mockVillages.find((v) => String(v.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.villages}/${id}`, payload));
  },
};

export const fieldsApi = {
  listByFarmer: async (farmerId) => {
    if (USE_MOCK_DATA) {
      return fieldsMockData.filter((fld) => String(fld.farmer_id) === String(farmerId));
    }
    return unwrapList(await api.get(endpoints.fields, { params: { farmer_id: farmerId } }));
  },
};
