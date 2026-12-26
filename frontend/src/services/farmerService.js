import { USE_MOCK_DATA } from '../config/appConfig';
import {
  farmersMockData,
  fieldsMockData,
  villagesMockData,
} from '../mockData/farmerData';
import api, { endpoints, unwrapData, unwrapList } from './httpClient';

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

    let userId = payload.user_id;
    // Backend requires an existing user_id with role 'farmer'.
    // When creating a farmer from the form, register the user account first.
    if (!userId) {
      const registered = unwrapData(
        await api.post(endpoints.auth.register, {
          name: payload.name,
          email: payload.email || undefined,
          phone: payload.phone || undefined,
          password: payload.password,
          role: 'farmer',
        })
      );
      userId = registered?.id ?? registered?.user?.id;
      if (!userId) {
        throw { message: 'Could not determine created user ID for farmer profile.' };
      }
      // registerUser already creates a farmer row for role='farmer'; update it with profile details.
      const farmerList = unwrapList(await api.get(endpoints.farmers));
      const createdRow = farmerList.find((f) => String(f.user_id) === String(userId));
      if (createdRow) {
        return unwrapData(
          await api.put(`${endpoints.farmers}/${createdRow.id}`, {
            village_id: payload.village_id ? Number(payload.village_id) : null,
            village_name: payload.village_name || undefined,
            address: payload.address || null,
            land_area:
              payload.land_area !== undefined && payload.land_area !== ''
                ? Number(payload.land_area)
                : null,
            status: payload.status ? String(payload.status).toLowerCase() : 'active',
            whatsapp_opt_in: payload.whatsapp_opt_in === true,
            preferred_language: payload.preferred_language === 'en' ? 'en' : 'hi',
          })
        );
      }
    }

    return unwrapData(
      await api.post(endpoints.farmers, {
        user_id: Number(userId),
        village_id: payload.village_id ? Number(payload.village_id) : null,
        village_name: payload.village_name || undefined,
        address: payload.address || null,
        land_area:
          payload.land_area !== undefined && payload.land_area !== ''
            ? Number(payload.land_area)
            : null,
        status: payload.status ? String(payload.status).toLowerCase() : 'active',
        whatsapp_opt_in: payload.whatsapp_opt_in === true,
        preferred_language: payload.preferred_language === 'en' ? 'en' : 'hi',
      })
    );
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
    return unwrapData(
      await api.put(`${endpoints.farmers}/${id}`, {
        name: payload.name !== undefined ? String(payload.name).trim() : undefined,
        phone: payload.phone !== undefined ? String(payload.phone).trim() : undefined,
        email: payload.email !== undefined ? String(payload.email).trim() : undefined,
        village_id: payload.village_id ? Number(payload.village_id) : null,
        village_name: payload.village_name || undefined,
        address: payload.address || null,
        land_area:
          payload.land_area !== undefined && payload.land_area !== ''
            ? Number(payload.land_area)
            : null,
        status: payload.status ? String(payload.status).toLowerCase() : undefined,
        whatsapp_opt_in:
          typeof payload.whatsapp_opt_in === 'boolean'
            ? payload.whatsapp_opt_in
            : undefined,
        preferred_language: payload.preferred_language || undefined,
      })
    );
  },

  updateWhatsappConsent: async (id, { whatsapp_opt_in, preferred_language }) => {
    return unwrapData(
      await api.patch(`${endpoints.farmers}/${id}/whatsapp-consent`, {
        whatsapp_opt_in: Boolean(whatsapp_opt_in),
        preferred_language: preferred_language === 'en' ? 'en' : 'hi',
      })
    );
  },

  getBookings: async (id) => {
    if (USE_MOCK_DATA) return [];
    const data = unwrapData(await api.get(`${endpoints.farmers}/${id}/bookings`));
    return data?.bookings ?? [];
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
    const list = unwrapList(await api.get(endpoints.villages));
    return list.find((v) => String(v.id) === String(id)) || null;
  },

  getFarmers: async (id) => {
    if (USE_MOCK_DATA) {
      return mockFarmers.filter((f) => String(f.village_id) === String(id));
    }
    const data = unwrapData(await api.get(`${endpoints.villages}/${id}/farmers`));
    if (Array.isArray(data)) return data;
    return Array.isArray(data?.farmers) ? data.farmers : [];
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const newVillage = { id: Date.now(), farmer_count: 0, ...payload };
      mockVillages = [newVillage, ...mockVillages];
      return newVillage;
    }
    return unwrapData(
      await api.post(endpoints.villages, {
        name: payload.name,
        district: payload.district || null,
        taluka: payload.taluka || null,
        pincode: payload.pincode || null,
        distance_km:
          payload.distance_km !== undefined && payload.distance_km !== ''
            ? Number(payload.distance_km)
            : null,
      })
    );
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockVillages = mockVillages.map((v) =>
        String(v.id) === String(id) ? { ...v, ...payload } : v
      );
      return mockVillages.find((v) => String(v.id) === String(id));
    }
    return unwrapData(
      await api.put(`${endpoints.villages}/${id}`, {
        name: payload.name,
        district: payload.district || null,
        taluka: payload.taluka || null,
        pincode: payload.pincode || null,
        distance_km:
          payload.distance_km !== undefined && payload.distance_km !== ''
            ? Number(payload.distance_km)
            : null,
      })
    );
  },
};

export const fieldsApi = {
  listByFarmer: async (farmerId) => {
    if (USE_MOCK_DATA) {
      return fieldsMockData.filter((fld) => String(fld.farmer_id) === String(farmerId));
    }
    return unwrapList(
      await api.get(endpoints.fields, {
        params: farmerId ? { farmer_id: farmerId } : undefined,
      })
    );
  },

  create: async (payload) => {
    return unwrapData(
      await api.post(endpoints.fields, {
        farmer_id: Number(payload.farmer_id),
        village_id: payload.village_id ? Number(payload.village_id) : null,
        name: payload.name,
        area_acres: payload.area_acres ? Number(payload.area_acres) : undefined,
        area_bigha: payload.area_bigha ? Number(payload.area_bigha) : undefined,
        bigha_to_acres_factor: payload.bigha_to_acres_factor
          ? Number(payload.bigha_to_acres_factor)
          : undefined,
      })
    );
  },

  remove: async (id) => {
    return unwrapData(await api.delete(`${endpoints.fields}/${id}`));
  },
};

export const groupsApi = {
  list: async () => unwrapList(await api.get(endpoints.groups)),
  create: async (payload) =>
    unwrapData(
      await api.post(endpoints.groups, {
        name: payload.name,
        village_id: payload.village_id ? Number(payload.village_id) : null,
      })
    ),
  update: async (id, payload) =>
    unwrapData(
      await api.put(`${endpoints.groups}/${id}`, {
        name: payload.name,
        village_id: payload.village_id ? Number(payload.village_id) : null,
      })
    ),
  remove: async (id) => unwrapData(await api.delete(`${endpoints.groups}/${id}`)),
  addMember: async (groupId, farmerId) =>
    unwrapData(
      await api.post(`${endpoints.groups}/${groupId}/members`, {
        farmer_id: Number(farmerId),
      })
    ),
  removeMember: async (groupId, farmerId) =>
    unwrapData(await api.delete(`${endpoints.groups}/${groupId}/members/${farmerId}`)),
  upsertRate: async (groupId, { equipment_type, special_rate }) =>
    unwrapData(
      await api.put(`${endpoints.groups}/${groupId}/rates`, {
        equipment_type: String(equipment_type).toLowerCase(),
        special_rate: Number(special_rate),
      })
    ),
  removeRate: async (groupId, overrideId) =>
    unwrapData(await api.delete(`${endpoints.groups}/${groupId}/rates/${overrideId}`)),
};
