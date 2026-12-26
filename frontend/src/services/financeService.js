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
let mockNotifications = [];

function escapePdfText(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/₹/g, 'Rs. ');
}

function buildMockPdfBlob(inv) {
  const lines = [
    ['Dharti Agri Rentals - INVOICE', 18, 780, true],
    ['Agricultural Equipment Rental & Services', 10, 760, false],
    [`Invoice Number: ${inv.invoice_number || `INV-${inv.id}`}`, 12, 725, true],
    [`Invoice Date: ${String(inv.invoice_date || '').slice(0, 10) || '-'}`, 10, 706, false],
    [`Due Date: ${String(inv.due_date || '').slice(0, 10) || '-'}`, 10, 690, false],
    [`Status: ${String(inv.status || 'unpaid').toUpperCase()}`, 10, 674, true],
    [`Bill To: ${inv.farmer_name || '-'}`, 11, 644, true],
    [`Village: ${inv.village_name || '-'}`, 10, 628, false],
    [`Equipment / Service: ${inv.equipment_name || inv.equipment_type || 'Equipment Rental'}`, 10, 600, false],
    [`Subtotal: Rs. ${Number(inv.subtotal_amount ?? inv.total_amount ?? 0).toFixed(2)}`, 10, 566, false],
    [`Additional Charges: Rs. ${Number(inv.additional_charges ?? 0).toFixed(2)}`, 10, 548, false],
    [`Deductions: Rs. ${Number(inv.deductions_amount ?? 0).toFixed(2)}`, 10, 530, false],
    ['GST / Tax: Rs. 0.00 (Exempt for farming machine hire)', 10, 512, false],
    [`Total Amount: Rs. ${Number(inv.total_amount ?? 0).toFixed(2)}`, 12, 486, true],
    [`Amount Paid: Rs. ${Number(inv.paid_amount ?? 0).toFixed(2)}`, 11, 466, false],
    [`Balance Due: Rs. ${Number(inv.balance_amount ?? 0).toFixed(2)}`, 12, 446, true],
    ['Payment Instructions: Pay via Cash or UPI with invoice number as reference.', 9, 410, false],
    ['Note: This invoice was generated from demo/mock mode data.', 9, 392, false],
  ];

  const streamOps = lines
    .map(([txt, size, y, bold]) => {
      const font = bold ? '/F2' : '/F1';
      return `BT ${font} ${size} Tf 50 ${y} Td (${escapePdfText(txt)}) Tj ET`;
    })
    .join('\n');

  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
    '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
    `6 0 obj << /Length ${streamOps.length} >> stream\n${streamOps}\nendstream endobj`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += `${obj}\n`;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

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

  getSummary: async (params) => {
    if (USE_MOCK_DATA) {
      const active = mockInvoices.filter(
        (i) => String(i.status || '').toLowerCase() !== 'cancelled'
      );
      return {
        total_invoices: mockInvoices.length,
        total_value: active.reduce((s, r) => s + Number(r.total_amount ?? 0), 0),
        paid_amount: active.reduce((s, r) => s + Number(r.paid_amount ?? 0), 0),
        outstanding_amount: active.reduce(
          (s, r) =>
            s +
            Number(
              r.balance_amount ??
                Number(r.total_amount ?? 0) - Number(r.paid_amount ?? 0)
            ),
          0
        ),
        overdue_count: active.filter(
          (r) => String(r.status || '').toLowerCase() === 'overdue'
        ).length,
      };
    }
    return unwrapData(await api.get(`${endpoints.invoices}/summary`, { params }));
  },

  getById: async (id) => {
    if (USE_MOCK_DATA) {
      return mockInvoices.find((inv) => String(inv.id) === String(id)) || null;
    }
    return unwrapData(await api.get(`${endpoints.invoices}/${id}`));
  },

  downloadPdf: async (id, filename) => {
    if (USE_MOCK_DATA) {
      const inv = mockInvoices.find((i) => String(i.id) === String(id)) || { id };
      const blob = buildMockPdfBlob(inv);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename || `${inv.invoice_number || `INV-${id}`}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      return;
    }
    const response = await api.get(`${endpoints.invoices}/${id}/pdf`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `INV-${id}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  generateFromBooking: async (bookingId, payload = {}) => {
    if (USE_MOCK_DATA) {
      const id = Date.now();
      const inv = {
        id,
        invoice_number: `INV-${new Date().getFullYear()}-${String(mockInvoices.length + 1).padStart(4, '0')}`,
        booking_id: Number(bookingId),
        farmer_name: 'Mock Farmer',
        invoice_date: new Date().toISOString().slice(0, 10),
        due_date: payload.due_date || null,
        subtotal_amount: 0,
        additional_charges: 0,
        deductions_amount: 0,
        total_amount: 0,
        paid_amount: 0,
        balance_amount: 0,
        status: payload.as_draft ? 'draft' : 'unpaid',
        notes: payload.notes || '',
        line_items: [],
        payments: [],
        audit_logs: [],
      };
      mockInvoices = [inv, ...mockInvoices];
      return inv;
    }
    return unwrapData(
      await api.post(`${endpoints.invoices}/bookings/${bookingId}`, payload)
    );
  },

  generateFromToolRental: async (rentalId, payload = {}) => {
    if (USE_MOCK_DATA) {
      const id = Date.now();
      const inv = {
        id,
        invoice_number: `INV-${new Date().getFullYear()}-${String(mockInvoices.length + 1).padStart(4, '0')}`,
        tool_rental_id: Number(rentalId),
        farmer_name: 'Mock Farmer',
        invoice_date: new Date().toISOString().slice(0, 10),
        due_date: payload.due_date || null,
        subtotal_amount: 0,
        additional_charges: 0,
        deductions_amount: 0,
        total_amount: 0,
        paid_amount: 0,
        balance_amount: 0,
        status: payload.as_draft ? 'draft' : 'unpaid',
        notes: payload.notes || '',
        line_items: [],
        payments: [],
        audit_logs: [],
      };
      mockInvoices = [inv, ...mockInvoices];
      return inv;
    }
    return unwrapData(
      await api.post(`${endpoints.invoices}/tool-rentals/${rentalId}`, payload)
    );
  },

  updateDraft: async (id, payload) => {
    if (USE_MOCK_DATA) {
      let updated = null;
      mockInvoices = mockInvoices.map((inv) => {
        if (String(inv.id) !== String(id)) return inv;
        const subtotal = Number(payload.subtotal_amount ?? inv.subtotal_amount ?? inv.total_amount ?? 0);
        const additional = Number(payload.additional_charges ?? inv.additional_charges ?? 0);
        const deductions = Number(payload.deductions_amount ?? inv.deductions_amount ?? 0);
        const total = Math.max(0, Number((subtotal + additional - deductions).toFixed(2)));
        const paid = Number(inv.paid_amount ?? 0);
        const balance = Math.max(0, Number((total - paid).toFixed(2)));
        updated = {
          ...inv,
          ...payload,
          subtotal_amount: subtotal,
          additional_charges: additional,
          deductions_amount: deductions,
          total_amount: total,
          balance_amount: balance,
        };
        return updated;
      });
      return updated;
    }
    return unwrapData(await api.put(`${endpoints.invoices}/${id}`, payload));
  },

  finalize: async (id) => {
    if (USE_MOCK_DATA) {
      let updated = null;
      mockInvoices = mockInvoices.map((inv) => {
        if (String(inv.id) !== String(id)) return inv;
        const balance = Number(inv.balance_amount ?? 0);
        const paid = Number(inv.paid_amount ?? 0);
        const status = balance <= 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
        updated = { ...inv, status };
        return updated;
      });
      return updated;
    }
    return unwrapData(await api.post(`${endpoints.invoices}/${id}/finalize`));
  },

  adjust: async (id, payload) => {
    if (USE_MOCK_DATA) {
      let updated = null;
      let errMsg = '';
      mockInvoices = mockInvoices.map((inv) => {
        if (String(inv.id) !== String(id)) return inv;
        const subtotal = Number(inv.subtotal_amount ?? inv.total_amount ?? 0);
        const additional = Number(payload.additional_charges ?? inv.additional_charges ?? 0);
        const deductions = Number(payload.deductions_amount ?? inv.deductions_amount ?? 0);
        const total = Math.max(0, Number((subtotal + additional - deductions).toFixed(2)));
        const paid = Number(inv.paid_amount ?? 0);
        if (total < paid) {
          errMsg = 'Adjusted total cannot be less than the amount already paid on this invoice.';
          return inv;
        }
        const balance = Number((total - paid).toFixed(2));
        const status =
          String(inv.status || '').toLowerCase() === 'draft'
            ? 'draft'
            : balance <= 0
            ? 'paid'
            : paid > 0
            ? 'partial'
            : 'unpaid';
        const audit = {
          id: Date.now(),
          created_at: new Date().toISOString().slice(0, 10),
          action: 'adjusted',
          performed_by_name: 'Admin',
          reason: payload.reason,
          old_total: Number(inv.total_amount ?? 0),
          new_total: total,
        };
        updated = {
          ...inv,
          subtotal_amount: subtotal,
          additional_charges: additional,
          deductions_amount: deductions,
          total_amount: total,
          balance_amount: balance,
          status,
          audit_logs: [audit, ...(inv.audit_logs || [])],
        };
        return updated;
      });
      if (errMsg) throw { message: errMsg };
      return updated;
    }
    return unwrapData(await api.post(`${endpoints.invoices}/${id}/adjust`, payload));
  },

  cancel: async (id, payload) => {
    if (USE_MOCK_DATA) {
      let updated = null;
      let errMsg = '';
      mockInvoices = mockInvoices.map((inv) => {
        if (String(inv.id) !== String(id)) return inv;
        if (Number(inv.paid_amount ?? 0) > 0) {
          errMsg = 'Cannot cancel an invoice that already has recorded payments.';
          return inv;
        }
        const audit = {
          id: Date.now(),
          created_at: new Date().toISOString().slice(0, 10),
          action: 'cancelled',
          performed_by_name: 'Admin',
          reason: payload.reason,
          old_total: Number(inv.total_amount ?? 0),
          new_total: 0,
        };
        updated = {
          ...inv,
          status: 'cancelled',
          cancelled_reason: payload.reason,
          audit_logs: [audit, ...(inv.audit_logs || [])],
        };
        return updated;
      });
      if (errMsg) throw { message: errMsg };
      return updated;
    }
    return unwrapData(await api.post(`${endpoints.invoices}/${id}/cancel`, payload));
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

export const settingsApi = {
  get: async () => {
    if (USE_MOCK_DATA) {
      return {
        business_name: 'Dharti Agri Rentals',
        contact_phone: '',
        contact_email: '',
        office_address: '',
        default_due_days: 15,
        gst_exempt_note:
          'GST is not charged: agricultural machine hire for farming services is GST-exempt.',
        payment_instructions:
          'Pay via Cash or UPI at the Dharti Agri Rentals office. Please quote the invoice number as reference.',
        default_rates: {
          tractor_rotavator: { label: 'Tractor + Rotavator', rate: 1000, unit: 'hour' },
          seed_drill: { label: 'Seed Drill', rate: 900, unit: 'acre' },
          combine_harvester: { label: 'Combine Harvester', rate: 2000, unit: 'acre' },
          small_tools: { label: 'Small Tools', rate: 300, unit: 'day' },
        },
      };
    }
    return unwrapData(await api.get(endpoints.settings));
  },

  update: async (payload) => {
    return unwrapData(await api.put(endpoints.settings, payload));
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
    if (USE_MOCK_DATA) return [...mockNotifications];
    return unwrapList(await api.get(endpoints.notifications, { params }));
  },
  retry: async (id) => {
    if (USE_MOCK_DATA) {
      let updated = null;
      mockNotifications = mockNotifications.map((n) => {
        if (String(n.id) !== String(id)) return n;
        updated = { ...n, status: 'sent', error_message: '' };
        return updated;
      });
      return updated || { status: 'sent' };
    }
    return unwrapData(await api.post(`${endpoints.notifications}/${id}/retry`));
  },
  sendPaymentReminder: async (invoiceId) => {
    if (USE_MOCK_DATA) {
      const inv = mockInvoices.find((i) => String(i.id) === String(invoiceId));
      const log = {
        id: Date.now(),
        event_type: 'payment_reminder',
        farmer_name: inv?.farmer_name || 'Farmer',
        recipient_phone: inv?.farmer_phone || '—',
        status: 'sent',
        message_text: `Reminder recorded for ${inv?.invoice_number || `INV-${invoiceId}`} (balance: ₹${Number(inv?.balance_amount ?? 0).toFixed(2)})`,
      };
      mockNotifications = [log, ...mockNotifications];
      return log;
    }
    return unwrapData(
      await api.post(`${endpoints.notifications}/reminders/${invoiceId}`)
    );
  },
};
