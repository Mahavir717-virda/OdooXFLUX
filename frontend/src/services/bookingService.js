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
    return unwrapList(await api.get(endpoints.bookings, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockBookings.find((b) => String(b.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.bookings}/${id}`));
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
        status: 'Pending',
        queue_position: mockBookings.length + 1,
        ...payload,
      };
      mockBookings = [created, ...mockBookings];
      return created;
    }
    return unwrapData(await api.post(endpoints.bookings, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockBookings = mockBookings.map((b) =>
        String(b.id) === String(id) ? { ...b, ...payload } : b
      );
      return mockBookings.find((b) => String(b.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.bookings}/${id}`, payload));
  },

  cancel: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockBookings = mockBookings.map((b) =>
        String(b.id) === String(id)
          ? { ...b, status: 'Cancelled', notes: payload?.reason || b.notes }
          : b
      );
      return mockBookings.find((b) => String(b.id) === String(id));
    }
    return unwrapData(await api.patch(`${endpoints.bookings}/${id}/cancel`, payload));
  },
};

export const schedulingApi = {
  getSchedule: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSchedule];
    }
    return unwrapList(await api.get(endpoints.schedule, { params }));
  },

  getAvailability: async (params) => {
    if (USE_MOCK_DATA) {
      return [...availabilityMockData];
    }
    return unwrapList(await api.get(endpoints.availability, { params }));
  },

  getConflicts: async (params) => {
    if (USE_MOCK_DATA) {
      return [...conflictsMockData];
    }
    return unwrapList(await api.get(endpoints.conflicts, { params }));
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
    return unwrapData(await api.post(`${endpoints.bookings}/${bookingId}/assign`, payload));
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
    return unwrapData(await api.post(endpoints.rainfall, payload));
  },
};

export const workTrackingApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockWorkJobs];
    }
    return unwrapList(await api.get(endpoints.workTracking, { params }));
  },

  startJob: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(id)
          ? { ...j, status: 'In Progress', start_meter_reading: payload.start_meter_reading }
          : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(id));
    }
    return unwrapData(await api.post(`${endpoints.workTracking}/${id}/start`, payload));
  },

  completeJob: async (id, payload, isFormData = false) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(id)
          ? {
              ...j,
              status: 'Completed',
              end_meter_reading: isFormData
                ? Number(payload.get('end_meter_reading'))
                : payload.end_meter_reading,
              actual_hours: isFormData
                ? Number(payload.get('actual_hours'))
                : payload.actual_hours,
              actual_area_acres: isFormData
                ? Number(payload.get('actual_area_acres'))
                : payload.actual_area_acres,
            }
          : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(id));
    }
    return unwrapData(
      await api.post(
        `${endpoints.workTracking}/${id}/complete`,
        payload,
        isFormData ? { headers: { 'Content-Type': 'multipart/form-data' } } : undefined
      )
    );
  },

  confirmJob: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockWorkJobs = mockWorkJobs.map((j) =>
        String(j.id) === String(id) ? { ...j, farmer_confirmed: true } : j
      );
      return mockWorkJobs.find((j) => String(j.id) === String(id));
    }
    return unwrapData(await api.post(`${endpoints.workTracking}/${id}/confirm`, payload));
  },
};

export const toolRentalsApi = {
  listTools: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockTools];
    }
    return unwrapList(await api.get(endpoints.tools, { params }));
  },

  listRentals: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockRentals];
    }
    return unwrapList(await api.get(endpoints.toolRentals, { params }));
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
    return unwrapData(await api.post(`${endpoints.toolRentals}/checkout`, payload));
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
    return unwrapData(await api.post(`${endpoints.toolRentals}/${id}/return`, payload));
  },
};

export const fuelRecordsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockFuel];
    }
    return unwrapList(await api.get(endpoints.fuelRecords, { params }));
  },

  getSummary: async (params) => {
    if (USE_MOCK_DATA) {
      // Returning empty array lets FuelRecords compute summary directly from mockFuel
      return [];
    }
    return unwrapList(await api.get(`${endpoints.fuelRecords}/summary`, { params }));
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
    return unwrapData(await api.post(endpoints.fuelRecords, payload));
  },
};
