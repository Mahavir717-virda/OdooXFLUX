import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { getTodayIST } from '../utils/validate.js';

function money(v) {
  return `Rs. ${Number(v ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generateReportPdfBuffer(report, settings = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 36 });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 36;
      const w = doc.page.width - 72;
      const forest = '#143d28';

      doc.rect(left, 32, w, 58).fill(forest);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(17)
        .text(`${settings.business_name || 'Dharti Agri Rentals'} — Financial & Analytics Report`, left + 14, 42);
      doc
        .fillColor('#d6eadb')
        .font('Helvetica')
        .fontSize(9.5)
        .text(
          `Period: ${report.period?.label || ''} (${report.period?.from || ''} to ${report.period?.to || ''})   |   Generated: ${getTodayIST()}`,
          left + 14,
          65
        );

      let y = 108;
      doc.fillColor(forest).font('Helvetica-Bold').fontSize(12).text('Executive Summary', left, y);
      y += 18;
      const s = report.summary || {};
      const kpis = [
        ['Total Revenue (Invoiced)', money(s.total_revenue)],
        ['Total Payments Collected', money(s.total_collected)],
        ['Total Expenses', money(s.total_expenses)],
        ['Net Operating Profit', money(s.net_profit)],
        ['Cash Balance (Collected − Exp)', money(s.cash_balance)],
        ['Outstanding Farmer Dues', money(s.outstanding_dues)],
        ['Completed Jobs', String(s.completed_jobs ?? 0)],
        ['Average Machine Utilization', `${s.machine_utilization_pct ?? 0}%`],
      ];
      kpis.forEach(([label, val]) => {
        doc.rect(left, y, w, 20).strokeColor('#dde4dd').stroke();
        doc.fillColor('#4f5e53').font('Helvetica').fontSize(9.5).text(label, left + 10, y + 6);
        doc.fillColor('#17241c').font('Helvetica-Bold').fontSize(9.5).text(val, left + 250, y + 6, {
          width: w - 260,
          align: 'right',
        });
        y += 20;
      });

      y += 16;
      doc.fillColor(forest).font('Helvetica-Bold').fontSize(12).text('Machine Profitability', left, y);
      y += 18;
      doc.rect(left, y, w, 20).fill(forest);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
      doc.text('Machine', left + 8, y + 6);
      doc.text('Jobs', left + 185, y + 6, { width: 40, align: 'right' });
      doc.text('Hours', left + 230, y + 6, { width: 50, align: 'right' });
      doc.text('Revenue', left + 285, y + 6, { width: 75, align: 'right' });
      doc.text('Expenses', left + 365, y + 6, { width: 75, align: 'right' });
      doc.text('Profit', left + 445, y + 6, { width: 70, align: 'right' });
      y += 20;

      (report.profitability || []).slice(0, 12).forEach((m, idx) => {
        if (idx % 2 === 1) doc.rect(left, y, w, 19).fill('#f7f9f6');
        doc.rect(left, y, w, 19).strokeColor('#e3e8e2').stroke();
        doc.fillColor('#17241c').font('Helvetica').fontSize(8.5);
        doc.text(String(m.equipment_name || '-'), left + 8, y + 5, { width: 170, ellipsis: true });
        doc.text(String(m.jobs_completed ?? 0), left + 185, y + 5, { width: 40, align: 'right' });
        doc.text(String(m.working_hours ?? 0), left + 230, y + 5, { width: 50, align: 'right' });
        doc.text(money(m.rental_revenue), left + 285, y + 5, { width: 75, align: 'right' });
        doc.text(money(m.total_operating_expenses), left + 365, y + 5, { width: 75, align: 'right' });
        doc.font('Helvetica-Bold').text(money(m.net_operating_profit), left + 445, y + 5, {
          width: 70,
          align: 'right',
        });
        y += 19;
      });

      y += 16;
      doc
        .fillColor('#5c6b60')
        .font('Helvetica')
        .fontSize(8)
        .text(
          'Note: Cancelled invoices and reversed payments are excluded. Expected subsidies are tracked separately and not counted as revenue.',
          left,
          y,
          { width: w }
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

export async function generateReportExcelBuffer(report, settings = {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.business_name || 'Dharti Agri Rentals';
  wb.created = new Date();

  // Sheet 1: Summary
  const sumSheet = wb.addWorksheet('Summary');
  sumSheet.columns = [
    { header: 'Metric', key: 'metric', width: 34 },
    { header: 'Value', key: 'value', width: 22 },
  ];
  sumSheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sumSheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF143D28' } };
  const s = report.summary || {};
  [
    ['Report Period', `${report.period?.from || ''} to ${report.period?.to || ''}`],
    ['Total Revenue (Invoiced)', Number(s.total_revenue ?? 0)],
    ['Total Payments Collected', Number(s.total_collected ?? 0)],
    ['Cash Collected', Number(s.cash_collected ?? 0)],
    ['UPI Collected', Number(s.upi_collected ?? 0)],
    ['Total Expenses', Number(s.total_expenses ?? 0)],
    ['Net Operating Profit', Number(s.net_profit ?? 0)],
    ['Cash Balance (Collected - Expenses)', Number(s.cash_balance ?? 0)],
    ['Outstanding Farmer Dues', Number(s.outstanding_dues ?? 0)],
    ['Completed Jobs', Number(s.completed_jobs ?? 0)],
    ['Average Machine Utilization (%)', Number(s.machine_utilization_pct ?? 0)],
  ].forEach(([metric, value]) => sumSheet.addRow({ metric, value }));

  // Sheet 2: Machine Profitability
  const profSheet = wb.addWorksheet('Profitability');
  profSheet.columns = [
    { header: 'Machine', key: 'equipment_name', width: 28 },
    { header: 'Jobs', key: 'jobs_completed', width: 10 },
    { header: 'Hours', key: 'working_hours', width: 12 },
    { header: 'Acres', key: 'acres_covered', width: 12 },
    { header: 'Revenue', key: 'rental_revenue', width: 15 },
    { header: 'Fuel', key: 'fuel_cost', width: 13 },
    { header: 'Maintenance', key: 'maintenance_cost', width: 14 },
    { header: 'Wages', key: 'operator_wages', width: 13 },
    { header: 'Other', key: 'other_expenses', width: 13 },
    { header: 'Total Expenses', key: 'total_operating_expenses', width: 16 },
    { header: 'Net Profit', key: 'net_operating_profit', width: 15 },
  ];
  profSheet.getRow(1).font = { bold: true };
  (report.profitability || []).forEach((r) => profSheet.addRow(r));

  // Sheet 3: Expenses
  const expSheet = wb.addWorksheet('Expenses');
  expSheet.columns = [
    { header: 'Date', key: 'expense_date', width: 14 },
    { header: 'Category', key: 'category', width: 16 },
    { header: 'Machine', key: 'equipment_name', width: 24 },
    { header: 'Description', key: 'description', width: 32 },
    { header: 'Amount', key: 'amount', width: 14 },
  ];
  expSheet.getRow(1).font = { bold: true };
  (report.expenses?.items || []).forEach((r) => expSheet.addRow(r));

  // Sheet 4: Outstanding Dues
  const duesSheet = wb.addWorksheet('Outstanding Dues');
  duesSheet.columns = [
    { header: 'Farmer', key: 'farmer_name', width: 24 },
    { header: 'Village', key: 'village_name', width: 18 },
    { header: 'Total Invoiced', key: 'total_invoiced', width: 16 },
    { header: 'Total Paid', key: 'total_paid', width: 14 },
    { header: 'Balance', key: 'outstanding_balance', width: 15 },
    { header: 'Overdue', key: 'overdue_amount', width: 15 },
    { header: 'Pending Invoices', key: 'pending_invoices', width: 16 },
  ];
  duesSheet.getRow(1).font = { bold: true };
  (report.dues?.by_farmer || []).forEach((r) => duesSheet.addRow(r));

  return Buffer.from(await wb.xlsx.writeBuffer());
}
