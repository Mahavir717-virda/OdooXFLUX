import * as r from '../services/report.service.js';
import * as analytics from '../services/report-analytics.service.js';
import { getSettings } from '../services/settings.service.js';
import {
  generateReportExcelBuffer,
  generateReportPdfBuffer,
} from '../services/report-export.service.js';
import { sendError, sendSuccess } from '../utils/response.js';
import { isValidDateStr } from '../utils/validate.js';

export async function dashboard(req, res, next) {
  try {
    const q = req.query;
    if ((q.from_date && !q.to_date) || (!q.from_date && q.to_date))
      return sendError(res, 'Provide both from_date and to_date when filtering a season.', 400);
    if (q.from_date && q.to_date) {
      if (!isValidDateStr(String(q.from_date)) || !isValidDateStr(String(q.to_date)))
        return sendError(res, 'from_date and to_date must be valid dates in YYYY-MM-DD format.', 400);
      if (String(q.to_date) < String(q.from_date))
        return sendError(res, 'to_date cannot be earlier than from_date.', 400);
    }
    return sendSuccess(
      res,
      'Owner dashboard report fetched successfully',
      await r.dashboard(q)
    );
  } catch (e) {
    next(e);
  }
}

export async function fullAnalytics(req, res, next) {
  try {
    return sendSuccess(
      res,
      'Analytics report fetched successfully',
      await analytics.getFullAnalytics(req.query)
    );
  } catch (e) {
    next(e);
  }
}

export async function addExpense(req, res, next) {
  try {
    const { category, amount, description, expense_date, equipment_id, payment_method, notes, attachment_url } = req.body;
    const validCategories = new Set(['diesel', 'maintenance', 'spare_parts', 'operator_wages', 'emi', 'other']);
    if (!validCategories.has(category)) {
      return sendError(res, 'Invalid expense category.', 400);
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return sendError(res, 'Expense amount must be greater than zero.', 400);
    }
    if (!description || !String(description).trim()) {
      return sendError(res, 'Description is required.', 400);
    }
    const created = await analytics.createOperationalExpense({
      category,
      amount,
      expense_date,
      equipment_id,
      description,
      payment_method,
      notes,
      attachment_url,
      recorded_by: req.user?.id || null,
    });
    return sendSuccess(res, 'Expense recorded successfully', created, 201);
  } catch (e) {
    next(e);
  }
}

export async function exportPdf(req, res, next) {
  try {
    const [report, settings] = await Promise.all([
      analytics.getFullAnalytics(req.query),
      getSettings(),
    ]);
    const buf = await generateReportPdfBuffer(report, settings);
    const filename = `dharti-report-${report.period?.from || 'all'}-to-${report.period?.to || 'all'}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buf.length);
    return res.send(buf);
  } catch (e) {
    next(e);
  }
}

export async function exportExcel(req, res, next) {
  try {
    const [report, settings] = await Promise.all([
      analytics.getFullAnalytics(req.query),
      getSettings(),
    ]);
    const buf = await generateReportExcelBuffer(report, settings);
    const filename = `dharti-report-${report.period?.from || 'all'}-to-${report.period?.to || 'all'}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', buf.length);
    return res.send(buf);
  } catch (e) {
    next(e);
  }
}
