import { USE_MOCK_DATA } from '../config/appConfig';
import api, { endpoints, unwrapData } from './httpClient';

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const EMPTY_ANALYTICS = {
  period: { from: '', to: '', label: 'Demo Mode (Connect live backend for real reports)' },
  summary: {
    total_revenue: 0,
    revenue_growth_pct: null,
    total_expenses: 0,
    emi_cash_outflow: 0,
    net_profit: 0,
    total_collected: 0,
    cash_collected: 0,
    upi_collected: 0,
    cash_balance: 0,
    outstanding_dues: 0,
    invoice_count: 0,
    avg_invoice_value: 0,
    partial_invoice_count: 0,
    unpaid_invoice_count: 0,
    completed_jobs: 0,
    machine_utilization_pct: null,
  },
  revenue: {
    by_equipment_type: [],
    by_village: [],
    by_farmer: [],
    by_month: [],
    by_season: [],
    invoices: [],
    collections_by_month: [],
  },
  expenses: { items: [], by_category: [], by_month: [], highest_category: null, total: 0, emi_cash_outflow: 0 },
  profitability: [],
  utilization: { items: [], highest: null, lowest: null },
  dues: { by_village: [], by_farmer: [], overdue_invoices: [], total_overdue: 0 },
  operator_wages: [],
  wages_by_month: [],
  subsidies: [],
  loans: [],
  formula_notes: {
    net_profit: 'Invoiced Rental Revenue (excluding cancelled & draft) − Operating Expenses (excluding loan EMI principal)',
    operating_expenses: 'Diesel + Maintenance + Spare Parts + Operator Wages + Other Operating Expenses (EMI shown separately as financing cash outflow)',
    cash_balance: 'Verified Payments Collected (excluding pending UPI & reversals) − Operating Expenses − EMI Outflow',
    utilization: '(Actual Working Hours ÷ Available Operating Hours [10 hrs/day minus maintenance & breakdown downtime]) × 100',
    subsidy: 'Expected, approved, and received subsidies are tracked separately and never counted as collected revenue.',
  },
};

export const reportsApi = {
  getAnalytics: async (params = {}) => {
    if (USE_MOCK_DATA) {
      return EMPTY_ANALYTICS;
    }
    return unwrapData(await api.get(`${endpoints.reports}/analytics`, { params }));
  },

  addExpense: async (payload) => {
    if (USE_MOCK_DATA) {
      throw {
        message:
          'Recording expenses requires the live backend database. Set VITE_USE_MOCK_DATA=false in frontend/.env.local and restart Vite.',
      };
    }
    return unwrapData(await api.post(`${endpoints.reports}/expenses`, payload));
  },

  exportPdf: async (params = {}) => {
    if (USE_MOCK_DATA) {
      throw {
        message:
          'PDF report export requires live database data. Set VITE_USE_MOCK_DATA=false in frontend/.env.local and restart Vite.',
      };
    }
    const res = await api.get(`${endpoints.reports}/export/pdf`, {
      params,
      responseType: 'blob',
    });
    const blob = new Blob([res.data], { type: 'application/pdf' });
    triggerDownload(blob, `dharti-analytics-report-${params.from_date || params.period || 'fy'}.pdf`);
  },

  exportExcel: async (params = {}) => {
    if (USE_MOCK_DATA) {
      throw {
        message:
          'Excel export requires live database data. Set VITE_USE_MOCK_DATA=false in frontend/.env.local and restart Vite.',
      };
    }
    const res = await api.get(`${endpoints.reports}/export/excel`, {
      params,
      responseType: 'blob',
    });
    const blob = new Blob([res.data], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerDownload(blob, `dharti-analytics-report-${params.from_date || params.period || 'fy'}.xlsx`);
  },
};
