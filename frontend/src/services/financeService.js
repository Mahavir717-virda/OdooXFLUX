import { USE_MOCK_DATA } from '../config/appConfig';
import {
  invoicesMockData,
  outstandingDuesMockData,
  paymentsMockData,
  subsidiesMockData,
  wageHistoryMockData,
  wagesMockData,
} from '../mockData/financeData';
import { equipmentMockData } from '../mockData/equipmentData';
import api, { endpoints, unwrapData, unwrapList } from './httpClient';

let mockInvoices = [...invoicesMockData];
let mockPayments = [...paymentsMockData];
let mockWages = [...wagesMockData];
let mockWageHistory = [...wageHistoryMockData];
let mockSubsidies = [...subsidiesMockData];

export const billingApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockInvoices];
    }
    return unwrapList(await api.get(endpoints.invoices, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockInvoices.find((inv) => String(inv.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.invoices}/${id}`));
  },
};

export const paymentsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockPayments];
    }
    return unwrapList(await api.get(endpoints.payments, { params }));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const inv = mockInvoices.find((i) => String(i.id) === String(payload.invoice_id));
      const newPayment = {
        id: Date.now(),
        receipt_number: `RCP-${Math.floor(500 + Math.random() * 500)}`,
        invoice_number: inv?.invoice_number || '—',
        farmer_name: inv?.farmer_name || 'Farmer',
        ...payload,
      };
      mockPayments = [newPayment, ...mockPayments];
      if (inv) {
        const updatedPaid = Number(inv.paid_amount ?? 0) + Number(payload.amount ?? 0);
        const updatedBalance = Math.max(0, Number(inv.total_amount ?? 0) - updatedPaid);
        const updatedStatus = updatedBalance <= 0 ? 'Paid' : 'Partial';
        mockInvoices = mockInvoices.map((i) =>
          String(i.id) === String(inv.id)
            ? {
                ...i,
                paid_amount: updatedPaid,
                balance_amount: updatedBalance,
                status: updatedStatus,
              }
            : i
        );
      }
      return newPayment;
    }
    return unwrapData(await api.post(endpoints.payments, payload));
  },

  getOutstandingDues: async (params) => {
    if (USE_MOCK_DATA) {
      return [...outstandingDuesMockData];
    }
    return unwrapList(await api.get(`${endpoints.payments}/dues`, { params }));
  },
};

export const wagesApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockWages];
    }
    return unwrapList(await api.get(endpoints.wages, { params }));
  },

  getHistory: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockWageHistory];
    }
    return unwrapList(await api.get(`${endpoints.wages}/history`, { params }));
  },

  recordPayment: async (id, payload) => {
    if (USE_MOCK_DATA) {
      const wage = mockWages.find((w) => String(w.id) === String(id));
      if (wage) {
        const updatedPaid = Number(wage.amount_paid ?? 0) + Number(payload.amount ?? 0);
        const status = updatedPaid >= Number(wage.amount_payable ?? 0) ? 'Paid' : 'Partial';
        mockWages = mockWages.map((w) =>
          String(w.id) === String(id) ? { ...w, amount_paid: updatedPaid, status } : w
        );
        mockWageHistory = [
          {
            id: Date.now(),
            operator_name: wage.operator_name,
            ...payload,
          },
          ...mockWageHistory,
        ];
      }
      return { ok: true };
    }
    return unwrapData(await api.post(`${endpoints.wages}/${id}/pay`, payload));
  },
};

export const subsidiesApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSubsidies];
    }
    return unwrapList(await api.get(endpoints.subsidies, { params }));
  },

  create: async (payload) => {
    if (USE_MOCK_DATA) {
      const eq = equipmentMockData.find((e) => String(e.id) === String(payload.equipment_id));
      const created = {
        id: Date.now(),
        equipment_name: eq?.name || 'Harvester',
        ...payload,
      };
      mockSubsidies = [created, ...mockSubsidies];
      return created;
    }
    return unwrapData(await api.post(endpoints.subsidies, payload));
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockSubsidies = mockSubsidies.map((s) =>
        String(s.id) === String(id) ? { ...s, ...payload } : s
      );
      return mockSubsidies.find((s) => String(s.id) === String(id));
    }
    return unwrapData(await api.put(`${endpoints.subsidies}/${id}`, payload));
  },
};
