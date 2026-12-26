import { USE_MOCK_DATA } from '../config/appConfig';
import {
  equipmentMockData,
  maintenanceAlertsMockData,
  maintenanceMockData,
  operatorsMockData,
  sparePartsMockData,
} from '../mockData/equipmentData';
import api, { endpoints, unwrapData, unwrapList } from './httpClient';

let mockEquipment = [...equipmentMockData];
let mockOperators = [...operatorsMockData];
let mockMaintenance = [...maintenanceMockData];
let mockSpareParts = [...sparePartsMockData];

export const equipmentApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockEquipment];
    }
    return unwrapList(await api.get(endpoints.equipment, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockEquipment.find((e) => String(e.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.equipment}/${id}`));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockEquipment = [created, ...mockEquipment];
      return created;
    }
    return unwrapData(await api.post(endpoints.equipment, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockEquipment = mockEquipment.map((e) =>
        String(e.id) === String(id) ? { ...e, ...payload } : e
      );
      return mockEquipment.find((e) => String(e.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.equipment}/${id}`, payload));
  },
};

export const operatorsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockOperators];
    }
    return unwrapList(await api.get(endpoints.operators, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockOperators.find((o) => String(o.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.operators}/${id}`));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockOperators = [created, ...mockOperators];
      return created;
    }
    return unwrapData(await api.post(endpoints.operators, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockOperators = mockOperators.map((o) =>
        String(o.id) === String(id) ? { ...o, ...payload } : o
      );
      return mockOperators.find((o) => String(o.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.operators}/${id}`, payload));
  },
};

export const maintenanceApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockMaintenance];
    }
    return unwrapList(await api.get(endpoints.maintenance, { params }));
  },

  getAlerts: async () => {
    if (USE_MOCK_DATA) {
      return maintenanceAlertsMockData;
    }
    return unwrapData(await api.get(`${endpoints.maintenance}/alerts`));
  },

  getHistory: async (equipmentId) => {
    if (USE_MOCK_DATA) {
      return mockMaintenance.filter((m) => String(m.equipment_id) === String(equipmentId));
    }
    return unwrapList(
      await api.get(`${endpoints.maintenance}/equipment/${equipmentId}/history`)
    );
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const eq = mockEquipment.find((e) => String(e.id) === String(payload.equipment_id));
      const created = { id: Date.now(), equipment_name: eq?.name || 'Equipment', ...payload };
      mockMaintenance = [created, ...mockMaintenance];
      return created;
    }
    return unwrapData(await api.post(endpoints.maintenance, payload));
  },

  reportBreakdown: async (payload) => {
    if (USE_MOCK_DATA) {
      const eq = mockEquipment.find((e) => String(e.id) === String(payload.equipment_id));
      const created = {
        id: Date.now(),
        service_type: 'Breakdown',
        equipment_name: eq?.name || 'Equipment',
        ...payload,
      };
      mockMaintenance = [created, ...mockMaintenance];
      return created;
    }
    return unwrapData(await api.post(`${endpoints.maintenance}/breakdown`, payload));
  },
};

export const sparePartsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSpareParts];
    }
    return unwrapList(await api.get(endpoints.spareParts, { params }));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockSpareParts = [created, ...mockSpareParts];
      return created;
    }
    return unwrapData(await api.post(endpoints.spareParts, payload));
  },

  updateQuantity: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockSpareParts = mockSpareParts.map((p) =>
        String(p.id) === String(id) ? { ...p, quantity: payload.quantity } : p
      );
      return mockSpareParts.find((p) => String(p.id) === String(id));
    }
    return unwrapData(await api.patch(`${endpoints.spareParts}/${id}/quantity`, payload));
  },
};
