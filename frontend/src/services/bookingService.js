import { USE_MOCK_DATA } from '../config/appConfig';
import {
  availabilityMockData,
  bookingsMockData,
  conflictsMockData,
  fuelRecordsMockData,
  rainfallMockData,
  scheduleMockData,
  toolRentalsMockData,
  workTrackingMockData,
} from '../mockData/bookingData';
import {
  equipmentMockData,
  operatorsMockData,
  toolsMockData,
} from '../mockData/equipmentData';
import { farmersMockData, villagesMockData } from '../mockData/farmerData';
import api, { endpoints, unwrapData, unwrapList } from './httpClient';

let mockBookings = [...bookingsMockData];
let mockSchedule = [...scheduleMockData];
let mockRainfall = [...rainfallMockData];
let mockWorkJobs = [...workTrackingMockData];
let mockTools = [...toolsMockData];
let mockRentals = [...toolRentalsMockData];
let mockFuel = [...fuelRecordsMockData];

function normalizeBooking(row) {
  if (!row) return row;
  const override = row.applicable_rate_override;
  return {
    ...row,
    approved_group_rate: override?.special_rate ?? row.approved_group_rate,
    priority_label: row.priority_approved
      ? row.priority_reason || 'Priority Approved'
      : row.priority_label,
  };
}

function normalizeWorkRow(row) {
  if (!row) return row;
  return {
    ...row,
    id: row.booking_id ?? row.id,
    start_meter_reading: row.start_meter ?? row.start_meter_reading,
    end_meter_reading: row.end_meter ?? row.end_meter_reading,
  };
}

function normalizeToolRental(row) {
  if (!row) return row;
  return {
    ...row,
    tool_id: row.equipment_id ?? row.tool_id,
    tool_name: row.equipment_name ?? row.tool_name,
  };
}

function normalizeFuel(row) {
  if (!row) return row;
  return {
    ...row,
    liters: row.fuel_litres ?? row.liters,
    price_per_liter: row.price_per_litre ?? row.price_per_liter,
  };
}

export const bookingsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      if (params?.status) {
        return mockBookings.filter(
          (b) => String(b.status).toLowerCase() === String(params.status).toLowerCase()
        );
      }
      return [...mockBookings];
    }
    const cleanParams = params
      ? {
          ...params,
          status: params.status ? String(params.status).toLowerCase() : undefined,
        }
      : undefined;
    return unwrapList(await api.get(endpoints.bookings, { params: cleanParams })).map(
      normalizeBooking
    );
  },

  listPending: async () => {
    if (USE_MOCK_DATA) {
      return mockBookings.filter((b) => String(b.status).toLowerCase() === 'pending');
    }
    return unwrapList(await api.get(`${endpoints.bookings}/pending`)).map(
      normalizeBooking
    );
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockBookings.find((b) => String(b.id) === String(id)) || null;
    }
    return normalizeBooking(unwrapData(await api.get(`${endpoints.bookings}/${id}`)));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const farmer = farmersMockData.find((f) => String(f.id) === String(payload.farmer_id));
      const village = villagesMockData.find((v) => String(v.id) === String(payload.village_id));
      const created = {
        id: Date.now(),
        booking_code: `BK-${Math.floor(1000 + Math.random() * 9000)}`,
        farmer_name: farmer?.name || 'Farmer',
        village_name: village?.name || 'Village',
        status: 'pending',
        queue_position: mockBookings.length + 1,
        ...payload,
      };
      mockBookings = [created, ...mockBookings];
      return created;
    }
    const body = {
      farmer_id: Number(payload.farmer_id),
      village_id: payload.village_id ? Number(payload.village_id) : null,
      area_acres:
        payload.area_acres !== undefined && payload.area_acres !== ''
          ? Number(payload.area_acres)
          : undefined,
      area_unit: payload.area_unit || undefined,
      area_value:
        payload.area_value !== undefined && payload.area_value !== ''
          ? Number(payload.area_value)
          : undefined,
      equipment_type: String(payload.equipment_type).toLowerCase(),
      equipment_types:
        Array.isArray(payload.equipment_types) && payload.equipment_types.length
          ? [...new Set(payload.equipment_types.map((t) => String(t).toLowerCase()))]
          : [String(payload.equipment_type).toLowerCase()],
      crop: payload.crop ? String(payload.crop).toLowerCase() : undefined,
      requested_date: payload.requested_date,
      request_source: String(payload.request_source || 'phone').toLowerCase(),
      notes: payload.notes || null,
      voice_note_url: payload.voice_note_url || null,
    };
    return normalizeBooking(unwrapData(await api.post(endpoints.bookings, body)));
  },

  createBulk: async (payload) => {
    const body = {
      farmer_ids: payload.farmer_ids.map(Number),
      village_id: payload.village_id ? Number(payload.village_id) : null,
      area_acres:
        payload.area_acres !== undefined && payload.area_acres !== ''
          ? Number(payload.area_acres)
          : undefined,
      equipment_type: String(payload.equipment_type).toLowerCase(),
      crop: payload.crop ? String(payload.crop).toLowerCase() : undefined,
      requested_date: payload.requested_date,
      request_source: String(payload.request_source || 'walk_in').toLowerCase(),
      notes: payload.notes || null,
    };
    return unwrapList(await api.post(`${endpoints.bookings}/bulk`, body));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockBookings = mockBookings.map((b) =>
        String(b.id) === String(id) ? { ...b, ...payload } : b
      );
      return mockBookings.find((b) => String(b.id) === String(id));
    }
    const body = {
      village_id: payload.village_id ? Number(payload.village_id) : undefined,
      area_acres:
        payload.area_acres !== undefined && payload.area_acres !== ''
          ? Number(payload.area_acres)
          : undefined,
      area_unit: payload.area_unit || undefined,
      area_value:
        payload.area_value !== undefined && payload.area_value !== ''
          ? Number(payload.area_value)
          : undefined,
      equipment_type: payload.equipment_type
        ? String(payload.equipment_type).toLowerCase()
        : undefined,
      equipment_types:
        Array.isArray(payload.equipment_types) && payload.equipment_types.length
          ? [...new Set(payload.equipment_types.map((t) => String(t).toLowerCase()))]
          : payload.equipment_type
            ? [String(payload.equipment_type).toLowerCase()]
            : undefined,
      crop: payload.crop ? String(payload.crop).toLowerCase() : undefined,
      requested_date: payload.requested_date || undefined,
      request_source: payload.request_source
        ? String(payload.request_source).toLowerCase()
        : undefined,
      notes: payload.notes || undefined,
      voice_note_url: payload.voice_note_url || undefined,
      status: payload.status ? String(payload.status).toLowerCase() : undefined,
    };
    return normalizeBooking(
      unwrapData(await api.put(`${endpoints.bookings}/${id}`, body))
    );
  },

  cancel: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockBookings = mockBookings.map((b) =>
        String(b.id) === String(id)
          ? { ...b, status: 'cancelled', notes: payload?.reason || b.notes }
          : b
      );
      return mockBookings.find((b) => String(b.id) === String(id));
    }
    // Backend uses POST /api/v1/bookings/:id/cancel
    return normalizeBooking(
      unwrapData(await api.post(`${endpoints.bookings}/${id}/cancel`, payload || {}))
    );
  },

  setPriority: async (id, { priority_approved, priority_reason }) => {
    return normalizeBooking(
      unwrapData(
        await api.put(`${endpoints.bookings}/${id}/priority`, {
          priority_approved: Boolean(priority_approved),
          priority_reason: priority_reason || null,
        })
      )
    );
  },
};

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export const schedulingApi = {
  getSchedule: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSchedule];
    }
    const list = unwrapList(await api.get(endpoints.schedule, { params }));
    return list.map((row) => ({
      ...row,
      travel_time_minutes: row.travel_minutes ?? row.travel_time_minutes,
    }));
  },

  getAvailability: async (params = {}) => {
    if (USE_MOCK_DATA) {
      return [...availabilityMockData];
    }
    const date = params.date || getTodayIST();
    const start_time = params.start_time || `${date}T06:00:00`;
    const end_time = params.end_time || `${date}T20:00:00`;
    const list = unwrapList(
      await api.get(endpoints.availability, {
        params: {
          start_time,
          end_time,
          equipment_type: params.equipment_type || undefined,
        },
      })
    );
    return list.map((eq) => ({
      ...eq,
      type: eq.equipment_type ?? eq.type,
      is_available: true,
      availability_status: 'Available',
    }));
  },

  getAvailableOperators: async (params = {}) => {
    if (USE_MOCK_DATA) {
      return [...operatorsMockData];
    }
    const date = params.date || getTodayIST();
    const start_time = params.start_time || `${date}T06:00:00`;
    const end_time = params.end_time || `${date}T20:00:00`;
    return unwrapList(
      await api.get(endpoints.operatorAvailability, {
        params: { start_time, end_time },
      })
    );
  },

  getSummary: async (params) => {
    return unwrapData(await api.get('/scheduling/summary', { params }));
  },

  getOperatorsSummary: async (params) => {
    return unwrapData(await api.get('/scheduling/operators-summary', { params }));
  },

  getFleetSummary: async (params) => {
    return unwrapList(await api.get('/scheduling/fleet-summary', { params }));
  },

  getConflicts: async () => {
    if (USE_MOCK_DATA) {
      return [...conflictsMockData];
    }
    // Backend prevents conflicts atomically inside POST /scheduling/assignments (returns 409).
    return [];
  },

  getTravelTimes: async (params) => {
    if (USE_MOCK_DATA) return [];
    return unwrapList(await api.get(endpoints.travelTimes, { params }));
  },

  saveTravelTime: async (payload) => {
    return unwrapData(
      await api.put(endpoints.travelTimes, {
        from_village_id: Number(payload.from_village_id),
        to_village_id: Number(payload.to_village_id),
        travel_minutes: Number(payload.travel_minutes),
      })
    );
  },

  assign: async (bookingId, payload) => {
    if (USE_MOCK_DATA) {
      const booking = mockBookings.find((b) => String(b.id) === String(bookingId));
      const eq = equipmentMockData.find((e) => String(e.id) === String(payload.equipment_id));
      const op = operatorsMockData.find((o) => String(o.id) === String(payload.operator_id));
      const newEntry = {
        id: Date.now(),
        queue_position: mockSchedule.length + 1,
        booking_id: bookingId,
        equipment_name: eq?.name || 'Equipment',
        operator_name: op?.name || 'Operator',
        farmer_name: booking?.farmer_name || 'Farmer',
        village_name: booking?.village_name || 'Village',
        start_time: payload.start_time,
        end_time: payload.end_time,
        travel_time_minutes: payload.travel_time_minutes,
        status: 'Scheduled',
      };
      mockSchedule = [newEntry, ...mockSchedule];
      mockBookings = mockBookings.map((b) =>
        String(b.id) === String(bookingId) ? { ...b, status: 'Scheduled' } : b
      );
      return newEntry;
    }
    return unwrapData(
      await api.post(endpoints.schedule, {
        booking_id: Number(bookingId),
        equipment_id: Number(payload.equipment_id),
        operator_id: Number(payload.operator_id),
        start_time: payload.start_time,
        end_time: payload.end_time,
        travel_from_village_id: payload.travel_from_village_id
          ? Number(payload.travel_from_village_id)
          : undefined,
      })
    );
  },
};

export const rainfallApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      if (params?.village_id) {
        return mockRainfall.filter((r) => String(r.village_id) === String(params.village_id));
      }
      return [...mockRainfall];
    }
    return unwrapList(await api.get(endpoints.rainfall, { params }));
  },

  summary: async ({ village_id, from_date, to_date }) => {
    return unwrapData(
      await api.get(endpoints.rainfallSummary, {
        params: { village_id, from_date, to_date },
      })
    );
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const village = villagesMockData.find((v) => String(v.id) === String(payload.village_id));
      const created = {
        id: Date.now(),
        village_name: village?.name || 'Village',
        accumulated_rainfall_mm: payload.rainfall_mm,
        accumulation_period: 'Demo entry',
        ...payload,
      };
      mockRainfall = [created, ...mockRainfall];
      return created;
    }
    return unwrapData(
      await api.post(endpoints.rainfall, {
        village_id: Number(payload.village_id),
        recorded_date: payload.recorded_date,
        rainfall_mm: Number(payload.rainfall_mm),
      })
    );
  },
};

export const workTrackingApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockWorkJobs];
    }
    return unwrapList(await api.get(endpoints.workTracking, { params })).map(
      normalizeWorkRow
    );
  },

  startJob: async (bookingId, payload) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(bookingId)
          ? { ...j, status: 'In Progress', start_meter_reading: payload.start_meter_reading }
          : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(bookingId));
    }
    return normalizeWorkRow(
      unwrapData(
        await api.post(`${endpoints.workTracking}/${bookingId}/start`, {
          start_meter: Number(payload.start_meter ?? payload.start_meter_reading),
        })
      )
    );
  },

  completeJob: async (bookingId, payload) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(bookingId)
          ? {
              ...j,
              status: 'Completed',
              end_meter_reading: payload.end_meter_reading,
              actual_hours: payload.actual_hours,
              actual_area_acres: payload.actual_area_acres,
            }
          : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(bookingId));
    }
    // Backend requires saving end_meter, actual_hours, actual_area_acres via PUT first,
    // then calling POST /work/:bookingId/complete.
    await api.put(`${endpoints.workTracking}/${bookingId}`, {
      end_meter: Number(payload.end_meter ?? payload.end_meter_reading),
      actual_hours:
        payload.actual_hours !== undefined && payload.actual_hours !== ''
          ? Number(payload.actual_hours)
          : undefined,
      actual_area_acres:
        payload.actual_area_acres !== undefined && payload.actual_area_acres !== ''
          ? Number(payload.actual_area_acres)
          : undefined,
      photo_url: payload.photo_url || undefined,
    });
    return normalizeWorkRow(
      unwrapData(await api.post(`${endpoints.workTracking}/${bookingId}/complete`))
    );
  },

  uploadPhoto: async (bookingId, dataUrl) => {
    return unwrapData(
      await api.post(`${endpoints.workTracking}/${bookingId}/photo`, {
        data_url: dataUrl,
      })
    );
  },

  confirmJob: async (bookingId) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(bookingId) ? { ...j, farmer_confirmed: true } : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(bookingId));
    }
    return normalizeWorkRow(
      unwrapData(await api.post(`${endpoints.workTracking}/${bookingId}/confirm`))
    );
  },
};

export const toolRentalsApi = {
  listTools: async () => {
    if (USE_MOCK_DATA) {
      return [...mockTools];
    }
    // Backend stores small tools (sprayer, water_pump) inside /equipment.
    const allEquipment = unwrapList(await api.get(endpoints.equipment));
    return allEquipment
      .filter((eq) => ['sprayer', 'water_pump'].includes(String(eq.equipment_type).toLowerCase()))
      .map((eq) => ({
        ...eq,
        category: eq.equipment_type,
        daily_rate: eq.rental_rate,
      }));
  },

  listRentals: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockRentals];
    }
    return unwrapList(await api.get(endpoints.toolRentals, { params })).map(
      normalizeToolRental
    );
  },

  listOverdue: async () => {
    if (USE_MOCK_DATA) return [];
    return unwrapList(await api.get(`${endpoints.toolRentals}/overdue`)).map(
      normalizeToolRental
    );
  },

  checkout: async (payload) => {
    if (USE_MOCK_DATA) {
      const tool = mockTools.find((t) => String(t.id) === String(payload.tool_id));
      const farmer = farmersMockData.find((f) => String(f.id) === String(payload.farmer_id));
      const created = {
        id: Date.now(),
        tool_name: tool?.name || 'Tool',
        farmer_name: farmer?.name || 'Farmer',
        status: 'Rented',
        ...payload,
      };
      mockTools = mockTools.map((t) =>
        String(t.id) === String(payload.tool_id) ? { ...t, status: 'Rented' } : t
      );
      mockRentals = [created, ...mockRentals];
      return created;
    }
    return normalizeToolRental(
      unwrapData(
        await api.post(`${endpoints.toolRentals}/checkout`, {
          farmer_id: Number(payload.farmer_id),
          equipment_id: Number(payload.equipment_id ?? payload.tool_id),
          checkout_date: payload.checkout_date,
          expected_return_date: payload.expected_return_date,
          deposit_amount:
            payload.deposit_amount !== undefined && payload.deposit_amount !== ''
              ? Number(payload.deposit_amount)
              : undefined,
          daily_rate:
            payload.daily_rate !== undefined && payload.daily_rate !== ''
              ? Number(payload.daily_rate)
              : undefined,
          condition_before: payload.condition_before || null,
        })
      )
    );
  },

  returnTool: async (id, payload) => {
    if (USE_MOCK_DATA) {
      const rental = mockRentals.find((r) => String(r.id) === String(id));
      if (rental) {
        mockTools = mockTools.map((t) =>
          String(t.id) === String(rental.tool_id) ? { ...t, status: 'Available' } : t
        );
      }
      mockRentals = mockRentals.map((r) =>
        String(r.id) === String(id) ? { ...r, ...payload, status: 'Completed' } : r
      );
      return mockRentals.find((r) => String(r.id) === String(id));
    }
    const body = {
      actual_return_date: payload.actual_return_date ?? payload.return_date,
      condition_after: payload.condition_after || null,
      damage_deduction:
        payload.damage_deduction !== undefined && payload.damage_deduction !== ''
          ? Number(payload.damage_deduction)
          : 0,
    };
    // Omit late_fee when blank so backend auto-calculates late fee from dates * daily_rate.
    if (payload.late_fee !== undefined && payload.late_fee !== '' && payload.late_fee !== null) {
      body.late_fee = Number(payload.late_fee);
    }
    return normalizeToolRental(
      unwrapData(await api.post(`${endpoints.toolRentals}/${id}/return`, body))
    );
  },
};

export const fuelRecordsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockFuel];
    }
    return unwrapList(await api.get(endpoints.fuelRecords, { params })).map(
      normalizeFuel
    );
  },

  getSummary: async () => {
    // Computed client-side from the real GET /api/v1/fuel records.
    return [];
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const eq = equipmentMockData.find((e) => String(e.id) === String(payload.equipment_id));
      const created = {
        id: Date.now(),
        equipment_name: eq?.name || 'Equipment',
        ...payload,
      };
      mockFuel = [created, ...mockFuel];
      return created;
    }
    return normalizeFuel(
      unwrapData(
        await api.post(endpoints.fuelRecords, {
          equipment_id: Number(payload.equipment_id),
          booking_id: payload.booking_id ? Number(payload.booking_id) : null,
          fuel_litres: Number(payload.fuel_litres ?? payload.liters),
          price_per_litre: Number(payload.price_per_litre ?? payload.price_per_liter),
          date: payload.date || undefined,
        })
      )
    );
  },
};
