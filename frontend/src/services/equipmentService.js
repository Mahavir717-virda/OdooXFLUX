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

function normalizeEquipment(row) {
  if (!row) return row;
  return {
    ...row,
    type: row.equipment_type ?? row.type,
    rate_unit: row.rental_unit ?? row.rate_unit,
  };
}

function normalizeOperator(row) {
  if (!row) return row;
  return {
    ...row,
    availability_status: row.status ?? row.availability_status,
  };
}

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function toNullableNumber(val) {
  if (val === undefined || val === null || val === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function normalizeMaintenance(row) {
  if (!row) return row;
  return {
    ...row,
    service_type: row.maintenance_type ?? row.service_type,
    engine_hour_reading: row.meter_reading ?? row.engine_hour_reading,
    next_service_threshold: row.next_service_hours ?? row.next_service_threshold,
    service_date: row.maintenance_date ?? row.service_date,
  };
}

function normalizePart(row) {
  if (!row) return row;
  return {
    ...row,
    unit_price: row.price ?? row.unit_price,
  };
}

export const equipmentApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockEquipment];
    }
    const list = unwrapList(await api.get(endpoints.equipment, { params }));
    return list.map(normalizeEquipment);
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockEquipment.find((e) => String(e.id) === String(id)) || null;
    }
    return normalizeEquipment(unwrapData(await api.get(`${endpoints.equipment}/${id}`)));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockEquipment = [created, ...mockEquipment];
      return created;
    }
    const body = {
      name: payload.name,
      equipment_type: String(payload.equipment_type || payload.type || '').toLowerCase(),
      rental_rate: Number(payload.rental_rate),
      rental_unit: String(payload.rental_unit || payload.rate_unit || 'hour').toLowerCase(),
      meter_reading:
        payload.meter_reading !== undefined && payload.meter_reading !== ''
          ? Number(payload.meter_reading)
          : 0,
      status: String(payload.status || 'available').toLowerCase(),
      code: payload.code || null,
      model: payload.model || null,
    };
    return normalizeEquipment(unwrapData(await api.post(endpoints.equipment, body)));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockEquipment = mockEquipment.map((e) =>
        String(e.id) === String(id) ? { ...e, ...payload } : e
      );
      return mockEquipment.find((e) => String(e.id) === String(id));
    }
    const body = {
      name: payload.name,
      equipment_type: String(payload.equipment_type || payload.type || '').toLowerCase(),
      rental_rate: Number(payload.rental_rate),
      rental_unit: String(payload.rental_unit || payload.rate_unit || 'hour').toLowerCase(),
      meter_reading:
        payload.meter_reading !== undefined && payload.meter_reading !== ''
          ? Number(payload.meter_reading)
          : undefined,
      code: payload.code ?? null,
      model: payload.model ?? null,
    };
    let updated = normalizeEquipment(
      unwrapData(await api.put(`${endpoints.equipment}/${id}`, body))
    );
    if (payload.status) {
      const nextStatus = String(payload.status).toLowerCase();
      if (nextStatus !== String(updated?.status || '').toLowerCase()) {
        updated = normalizeEquipment(
          unwrapData(
            await api.patch(`${endpoints.equipment}/${id}/status`, { status: nextStatus })
          )
        );
      }
    }
    return updated;
  },

  updateStatus: async (id, status) => {
    if (USE_MOCK_DATA) return null;
    return normalizeEquipment(
      unwrapData(
        await api.patch(`${endpoints.equipment}/${id}/status`, {
          status: String(status).toLowerCase(),
        })
      )
    );
  },
};

export const operatorsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockOperators];
    }
    const list = unwrapList(await api.get(endpoints.operators, { params }));
    return list.map(normalizeOperator);
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockOperators.find((o) => String(o.id) === String(id)) || null;
    }
    return normalizeOperator(unwrapData(await api.get(`${endpoints.operators}/${id}`)));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockOperators = [created, ...mockOperators];
      return created;
    }

    let userId = payload.user_id;
    if (!userId) {
      const registered = unwrapData(
        await api.post(endpoints.auth.register, {
          name: payload.name,
          email: payload.email || undefined,
          phone: payload.phone || undefined,
          password: payload.password,
          role: 'operator',
        })
      );
      userId = registered?.id ?? registered?.user?.id;
      if (!userId) {
        throw { message: 'Could not determine created user ID for operator profile.' };
      }
    }

    const body = {
      user_id: Number(userId),
      phone: payload.phone || undefined,
      status: String(payload.status || payload.availability_status || 'available').toLowerCase(),
      license_number: payload.license_number || null,
      skills: payload.skills || null,
    };
    return normalizeOperator(unwrapData(await api.post(endpoints.operators, body)));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockOperators = mockOperators.map((o) =>
        String(o.id) === String(id) ? { ...o, ...payload } : o
      );
      return mockOperators.find((o) => String(o.id) === String(id));
    }
    return normalizeOperator(
      unwrapData(
        await api.put(`${endpoints.operators}/${id}`, {
          phone: payload.phone || undefined,
          status: String(
            payload.status || payload.availability_status || 'available'
          ).toLowerCase(),
          license_number: payload.license_number ?? null,
          skills: payload.skills ?? null,
        })
      )
    );
  },
};

export const maintenanceApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockMaintenance];
    }
    const list = unwrapList(await api.get(endpoints.maintenance, { params }));
    return list.map(normalizeMaintenance);
  },

  getAlerts: async () => {
    if (USE_MOCK_DATA) {
      return maintenanceAlertsMockData;
    }
    const [upcoming, breakdowns, equipmentUnderMaint, allMaint] = await Promise.all([
      api
        .get(`${endpoints.maintenance}/upcoming`)
        .then((res) => unwrapList(res))
        .catch(() => []),
      api
        .get(`${endpoints.maintenance}/breakdowns`)
        .then((res) => unwrapList(res))
        .catch(() => []),
      api
        .get(endpoints.equipment, { params: { status: 'maintenance' } })
        .then((res) => unwrapList(res))
        .catch(() => []),
      api
        .get(endpoints.maintenance)
        .then((res) => unwrapList(res))
        .catch(() => []),
    ]);

    const openBreakdowns = breakdowns.filter(
      (b) => String(b.status || '').toLowerCase() !== 'completed'
    );
    const openRecords = allMaint.filter(
      (m) => String(m.status || '').toLowerCase() !== 'completed'
    );

    // Fetch affected bookings for active maintenance/breakdowns
    const affectedSets = await Promise.all(
      openRecords.slice(0, 15).map((m) =>
        api
          .get(`${endpoints.maintenance}/${m.id}/affected-bookings`)
          .then((res) => unwrapList(res))
          .catch(() => [])
      )
    );
    const affectedMap = new Map();
    affectedSets.flat().forEach((row) => {
      affectedMap.set(String(row.assignment_id ?? row.id), row);
    });

    return {
      under_maintenance: equipmentUnderMaint.map(normalizeEquipment),
      upcoming_services: upcoming.map(normalizeMaintenance),
      breakdowns: openBreakdowns.map(normalizeMaintenance),
      affected_bookings: Array.from(affectedMap.values()),
    };
  },

  getHistory: async (equipmentId) => {
    if (USE_MOCK_DATA) {
      return mockMaintenance.filter((m) => String(m.equipment_id) === String(equipmentId));
    }
    const list = unwrapList(
      await api.get(endpoints.maintenance, { params: { equipment_id: equipmentId } })
    );
    return list.map(normalizeMaintenance);
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const eq = mockEquipment.find((e) => String(e.id) === String(payload.equipment_id));
      const created = { id: Date.now(), equipment_name: eq?.name || 'Equipment', ...payload };
      mockMaintenance = [created, ...mockMaintenance];
      return created;
    }
    const body = {
      equipment_id: Number(payload.equipment_id),
      maintenance_type: String(
        payload.maintenance_type || payload.service_type || 'regular_service'
      ).toLowerCase(),
      description: payload.description || null,
      meter_reading: toNullableNumber(
        payload.meter_reading ?? payload.engine_hour_reading
      ),
      cost: toNullableNumber(payload.cost) ?? 0,
      maintenance_date:
        payload.maintenance_date || payload.service_date || getTodayIST(),
      scheduled_end_date: payload.scheduled_end_date || null,
      next_service_hours: toNullableNumber(
        payload.next_service_hours ?? payload.next_service_threshold
      ),
      status: String(payload.status || 'pending').toLowerCase(),
    };
    return normalizeMaintenance(unwrapData(await api.post(endpoints.maintenance, body)));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) return null;
    const body = {
      maintenance_type: payload.maintenance_type || payload.service_type || undefined,
      description: payload.description === undefined ? undefined : payload.description || null,
      meter_reading: toNullableNumber(
        payload.meter_reading ?? payload.engine_hour_reading
      ),
      cost: toNullableNumber(payload.cost),
      maintenance_date:
        payload.maintenance_date || payload.service_date || undefined,
      scheduled_end_date:
        payload.scheduled_end_date === undefined
          ? undefined
          : payload.scheduled_end_date || null,
      next_service_hours: toNullableNumber(
        payload.next_service_hours ?? payload.next_service_threshold
      ),
      status: payload.status ? String(payload.status).toLowerCase() : undefined,
    };
    return normalizeMaintenance(
      unwrapData(await api.put(`${endpoints.maintenance}/${id}`, body))
    );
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
    return maintenanceApi.create({
      ...payload,
      maintenance_type: 'breakdown',
      status: payload.status || 'pending',
    });
  },

  usePart: async (maintenanceId, { spare_part_id, quantity_used }) => {
    return unwrapData(
      await api.post(`${endpoints.maintenance}/${maintenanceId}/parts`, {
        spare_part_id: Number(spare_part_id),
        quantity_used: Number(quantity_used),
      })
    );
  },

  getUsedParts: async (maintenanceId) => {
    return unwrapList(await api.get(`${endpoints.maintenance}/${maintenanceId}/parts`));
  },
};

export const sparePartsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSpareParts];
    }
    const list = unwrapList(await api.get(endpoints.spareParts, { params }));
    return list.map(normalizePart);
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const created = { id: Date.now(), ...payload };
      mockSpareParts = [created, ...mockSpareParts];
      return created;
    }
    const body = {
      name: payload.name,
      unit: payload.unit || 'pcs',
      quantity: Number(payload.quantity ?? 0),
      price: Number(payload.price ?? payload.unit_price ?? 0),
      part_code: payload.part_code || null,
      category: payload.category || null,
      min_stock: Number(payload.min_stock ?? 0),
    };
    return normalizePart(unwrapData(await api.post(endpoints.spareParts, body)));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockSpareParts = mockSpareParts.map((p) =>
        String(p.id) === String(id) ? { ...p, ...payload } : p
      );
      return mockSpareParts.find((p) => String(p.id) === String(id));
    }
    const body = {
      name: payload.name || undefined,
      part_code: payload.part_code === undefined ? undefined : payload.part_code || null,
      category: payload.category === undefined ? undefined : payload.category || null,
      unit: payload.unit || undefined,
      quantity: toNullableNumber(payload.quantity),
      price: toNullableNumber(payload.price ?? payload.unit_price),
      min_stock: toNullableNumber(payload.min_stock),
    };
    return normalizePart(unwrapData(await api.put(`${endpoints.spareParts}/${id}`, body)));
  },

  updateQuantity: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockSpareParts = mockSpareParts.map((p) =>
        String(p.id) === String(id) ? { ...p, quantity: payload.quantity } : p
      );
      return mockSpareParts.find((p) => String(p.id) === String(id));
    }
    return normalizePart(
      unwrapData(
        await api.put(`${endpoints.spareParts}/${id}`, {
          quantity: Number(payload.quantity),
        })
      )
    );
  },
};
