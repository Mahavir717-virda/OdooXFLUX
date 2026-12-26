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

function normalizePayment(row) {
  if (!row) return row;
  return {
    ...row,
    transaction_reference: row.transaction_id ?? row.transaction_reference,
  };
}

function normalizeWage(row) {
  if (!row) return row;
  const isPaid = String(row.status || '').toLowerCase() === 'paid';
  return {
    ...row,
    amount_payable: row.amount ?? row.amount_payable,
    amount_paid: isPaid ? row.amount ?? row.amount_paid : 0,
  };
}

function normalizeSubsidy(row) {
  if (!row) return row;
  return {
    ...row,
    claim_status: row.status ?? row.claim_status,
  };
}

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

  generateFromBooking: async (bookingId, payload = {}) => {
    return unwrapData(
      await api.post(`${endpoints.invoices}/bookings/${bookingId}`, payload)
    );
  },

  generateFromToolRental: async (rentalId, payload = {}) => {
    return unwrapData(
      await api.post(`${endpoints.invoices}/tool-rentals/${rentalId}`, payload)
    );
  },

  getDues: async () => {
    if (USE_MOCK_DATA) return [...outstandingDuesMockData];
    return unwrapList(await api.get(endpoints.dues));
  },

  getReminders: async () => {
    if (USE_MOCK_DATA) return [];
    return unwrapList(await api.get(endpoints.reminders));
  },
};

export const paymentsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockPayments];
    }
    return unwrapList(await api.get(endpoints.payments, { params })).map(
      normalizePayment
    );
  },

  listByInvoice: async (invoiceId) => {
    return unwrapList(await api.get(`${endpoints.payments}/invoices/${invoiceId}`)).map(
      normalizePayment
    );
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
      return newPayment;
    }
    const method = String(payload.payment_method || 'cash').toLowerCase();
    const txId = payload.transaction_id || payload.transaction_reference || undefined;
    return normalizePayment(
      unwrapData(
        await api.post(endpoints.payments, {
          invoice_id: Number(payload.invoice_id),
          amount: Number(payload.amount),
          payment_method: method,
          transaction_id: method === 'upi' ? txId : txId || null,
        })
      )
    );
  },

  getOutstandingDues: async () => {
    if (USE_MOCK_DATA) {
      return [...outstandingDuesMockData];
    }
    // Backend serves outstanding dues at GET /api/v1/billing/dues
    return unwrapList(await api.get(endpoints.dues));
  },
};

export const wagesApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockWages];
    }
    return unwrapList(await api.get(endpoints.wages, { params })).map(normalizeWage);
  },

  getHistory: async () => {
    if (USE_MOCK_DATA) {
      return [...mockWageHistory];
    }
    const paid = unwrapList(
      await api.get(endpoints.wages, { params: { status: 'paid' } })
    );
    return paid.map(normalizeWage);
  },

  create: async (payload) => {
    return normalizeWage(
      unwrapData(
        await api.post(endpoints.wages, {
          booking_id: Number(payload.booking_id),
          amount: Number(payload.amount),
          status: payload.status ? String(payload.status).toLowerCase() : 'pending',
          payment_date: payload.payment_date || undefined,
        })
      )
    );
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
      }
      return { ok: true };
    }
    return normalizeWage(
      unwrapData(
        await api.put(`${endpoints.wages}/${id}/pay`, {
          payment_date: payload?.payment_date || undefined,
        })
      )
    );
  },
};

export const subsidiesApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) {
      return [...mockSubsidies];
    }
    return unwrapList(await api.get(endpoints.subsidies, { params })).map(
      normalizeSubsidy
    );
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
    return normalizeSubsidy(
      unwrapData(
        await api.post(endpoints.subsidies, {
          equipment_id: Number(payload.equipment_id),
          purchase_amount: Number(payload.purchase_amount),
          subsidy_percentage: Number(payload.subsidy_percentage ?? 40),
          status: String(payload.status || payload.claim_status || 'submitted').toLowerCase(),
          claim_date: payload.claim_date || undefined,
        })
      )
    );
  },

  update: async (id, payload) => {
    if (USE_MOCK_DATA) {
      mockSubsidies = mockSubsidies.map((s) =>
        String(s.id) === String(id) ? { ...s, ...payload } : s
      );
      return mockSubsidies.find((s) => String(s.id) === String(id));
    }
    return normalizeSubsidy(
      unwrapData(
        await api.put(`${endpoints.subsidies}/${id}`, {
          status: payload.status
            ? String(payload.status).toLowerCase()
            : payload.claim_status
            ? String(payload.claim_status).toLowerCase()
            : undefined,
          claimed_amount:
            payload.claimed_amount !== undefined && payload.claimed_amount !== ''
              ? Number(payload.claimed_amount)
              : undefined,
          claim_date: payload.claim_date || undefined,
        })
      )
    );
  },
};

export const emisApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) return [];
    return unwrapList(await api.get(`${endpoints.payments}/emis`, { params }));
  },
  create: async (payload) => {
    return unwrapData(
      await api.post(`${endpoints.payments}/emis`, {
        equipment_id: Number(payload.equipment_id),
        lender_name: payload.lender_name || null,
        emi_amount: Number(payload.emi_amount),
        due_date: payload.due_date,
      })
    );
  },
  pay: async (id, paid_date) => {
    return unwrapData(
      await api.put(`${endpoints.payments}/emis/${id}/pay`, {
        paid_date: paid_date || undefined,
      })
    );
  },
};

export const notificationsApi = {
  list: async (params) => {
    if (USE_MOCK_DATA) return [];
    return unwrapList(await api.get(endpoints.notifications, { params }));
  },
  retry: async (id) => {
    return unwrapData(await api.post(`${endpoints.notifications}/${id}/retry`));
  },
  sendPaymentReminder: async (invoiceId) => {
    return unwrapData(
      await api.post(`${endpoints.notifications}/reminders/${invoiceId}`)
    );
  },
};
