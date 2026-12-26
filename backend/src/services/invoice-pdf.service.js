import PDFDocument from 'pdfkit';

function formatMoney(val) {
  const num = Number(val ?? 0);
  return `Rs. ${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(val) {
  if (!val) return '-';
  return String(val).slice(0, 10);
}

function statusLabel(status) {
  const map = {
    draft: 'DRAFT',
    unpaid: 'UNPAID',
    partial: 'PARTIALLY PAID',
    paid: 'PAID',
    overdue: 'OVERDUE',
    cancelled: 'CANCELLED',
  };
  return map[String(status || '').toLowerCase()] || String(status || 'UNPAID').toUpperCase();
}

export function generateInvoicePdfBuffer(invoice, settings = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width - 80;
      const left = 40;
      const forest = '#143d28';
      const muted = '#5c6b60';
      const border = '#d5ded6';
      const lightBg = '#f4f6f1';

      const businessName = settings.business_name || 'Dharti Agri Rentals';
      const invoiceNo = invoice.invoice_number || `INV-${invoice.id}`;

      // Top Header Bar
      doc.rect(left, 36, pageWidth, 68).fill(forest);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(businessName, left + 16, 48, { width: 320 });
      doc
        .fillColor('#d6eadb')
        .font('Helvetica')
        .fontSize(9.5)
        .text('Agricultural Equipment Rental & Services', left + 16, 73);
      if (settings.contact_phone || settings.contact_email) {
        doc.text(
          [settings.contact_phone, settings.contact_email].filter(Boolean).join('  |  '),
          left + 16,
          86
        );
      }

      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(18)
        .text('INVOICE', left + 340, 48, { width: pageWidth - 356, align: 'right' });
      doc
        .fillColor('#d6eadb')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(invoiceNo, left + 340, 71, { width: pageWidth - 356, align: 'right' });
      doc
        .fontSize(9)
        .text(statusLabel(invoice.status), left + 340, 86, {
          width: pageWidth - 356,
          align: 'right',
        });

      // Parties & Invoice Metadata boxes
      let y = 122;
      const half = (pageWidth - 14) / 2;

      doc.roundedRect(left, y, half, 86, 6).fillAndStroke(lightBg, border);
      doc
        .fillColor(forest)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('BILL TO (FARMER)', left + 12, y + 10);
      doc
        .fillColor('#17241c')
        .font('Helvetica-Bold')
        .fontSize(12)
        .text(invoice.farmer_name || '-', left + 12, y + 25, { width: half - 24 });
      doc.font('Helvetica').fontSize(9.5).fillColor(muted);
      doc.text(`Phone: ${invoice.farmer_phone || '-'}`, left + 12, y + 43, {
        width: half - 24,
      });
      doc.text(`Village: ${invoice.village_name || '-'}`, left + 12, y + 57, {
        width: half - 24,
      });
      if (invoice.farmer_address) {
        doc.text(`Address: ${invoice.farmer_address}`, left + 12, y + 70, {
          width: half - 24,
          ellipsis: true,
        });
      }

      const rightBoxX = left + half + 14;
      doc.roundedRect(rightBoxX, y, half, 86, 6).fillAndStroke(lightBg, border);
      doc
        .fillColor(forest)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('INVOICE & JOB DETAILS', rightBoxX + 12, y + 10);
      doc.font('Helvetica').fontSize(9.5).fillColor('#17241c');
      const metaLines = [
        ['Invoice Date', formatDate(invoice.invoice_date)],
        ['Due Date', formatDate(invoice.due_date)],
        [
          'Reference',
          invoice.booking_id
            ? `Booking #${invoice.booking_id}${invoice.job_id ? ` / Job #${invoice.job_id}` : ''}`
            : invoice.tool_rental_id
            ? `Tool Rental #${invoice.tool_rental_id}`
            : '-',
        ],
        ['Equipment', invoice.equipment_name || invoice.equipment_type || '-'],
      ];
      metaLines.forEach(([k, v], idx) => {
        const ly = y + 25 + idx * 14;
        doc.fillColor(muted).font('Helvetica').text(k, rightBoxX + 12, ly);
        doc
          .fillColor('#17241c')
          .font('Helvetica-Bold')
          .text(String(v), rightBoxX + 100, ly, {
            width: half - 112,
            align: 'right',
            ellipsis: true,
          });
      });

      y += 100;

      // Operator & work metrics strip
      doc.roundedRect(left, y, pageWidth, 34, 6).strokeColor(border).stroke();
      const metrics = [
        ['Operator', invoice.operator_name || 'Not Applicable'],
        ['Crop', invoice.crop || '-'],
        ['Actual Hours', invoice.actual_hours != null ? String(invoice.actual_hours) : '-'],
        [
          'Actual Acres',
          invoice.actual_area_acres != null ? String(invoice.actual_area_acres) : '-',
        ],
      ];
      const mWidth = pageWidth / metrics.length;
      metrics.forEach(([label, val], idx) => {
        const mx = left + idx * mWidth + 10;
        doc
          .fillColor(muted)
          .font('Helvetica')
          .fontSize(7.5)
          .text(label.toUpperCase(), mx, y + 7);
        doc
          .fillColor('#17241c')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(val, mx, y + 18, { width: mWidth - 16, ellipsis: true });
      });

      y += 50;

      // Itemized Charges Table Header
      const colX = {
        idx: left + 8,
        desc: left + 30,
        qty: left + 295,
        unit: left + 350,
        rate: left + 398,
        amt: left + 455,
      };

      doc.rect(left, y, pageWidth, 24).fill(forest);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
      doc.text('#', colX.idx, y + 7);
      doc.text('Service / Item Description', colX.desc, y + 7);
      doc.text('Qty', colX.qty, y + 7, { width: 45, align: 'right' });
      doc.text('Unit', colX.unit, y + 7, { width: 40, align: 'center' });
      doc.text('Rate', colX.rate, y + 7, { width: 52, align: 'right' });
      doc.text('Amount', colX.amt, y + 7, { width: 55, align: 'right' });
      y += 24;

      const items = Array.isArray(invoice.line_items) && invoice.line_items.length > 0
        ? invoice.line_items
        : [
            {
              description: invoice.service_description || 'Agricultural Equipment Rental Service',
              quantity: invoice.actual_hours ?? invoice.actual_area_acres ?? 1,
              unit: invoice.rental_unit || 'unit',
              unit_rate: invoice.total_amount,
              amount: invoice.total_amount,
            },
          ];

      items.forEach((item, i) => {
        const rowH = 26;
        if (i % 2 === 1) {
          doc.rect(left, y, pageWidth, rowH).fill('#f9fbf8');
        }
        doc.rect(left, y, pageWidth, rowH).strokeColor(border).stroke();
        doc.fillColor('#17241c').font('Helvetica').fontSize(9);
        doc.text(String(i + 1), colX.idx, y + 8);
        doc.text(String(item.description || '-'), colX.desc, y + 8, {
          width: 255,
          ellipsis: true,
        });
        doc.text(String(item.quantity ?? '-'), colX.qty, y + 8, {
          width: 45,
          align: 'right',
        });
        doc.text(String(item.unit || '-'), colX.unit, y + 8, {
          width: 40,
          align: 'center',
        });
        doc.text(formatMoney(item.unit_rate), colX.rate - 10, y + 8, {
          width: 62,
          align: 'right',
        });
        doc
          .font('Helvetica-Bold')
          .text(formatMoney(item.amount), colX.amt - 15, y + 8, {
            width: 70,
            align: 'right',
          });
        y += rowH;
      });

      y += 18;

      // Left column: GST & Payment Instructions; Right column: Totals Box
      const noteW = 265;
      doc.roundedRect(left, y, noteW, 112, 6).fillAndStroke(lightBg, border);
      doc
        .fillColor(forest)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('TAX / GST INFORMATION', left + 12, y + 10);
      doc
        .fillColor('#17241c')
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          settings.gst_exempt_note ||
            'GST is not charged: agricultural machine hire for farming services is GST-exempt.',
          left + 12,
          y + 23,
          { width: noteW - 24 }
        );
      doc
        .fillColor(forest)
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('PAYMENT INSTRUCTIONS', left + 12, y + 58);
      doc
        .fillColor(muted)
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          settings.payment_instructions ||
            'Pay via Cash or UPI at the Dharti Agri Rentals office. Quote invoice number as reference.',
          left + 12,
          y + 71,
          { width: noteW - 24 }
        );

      const totX = left + noteW + 20;
      const totW = pageWidth - noteW - 20;
      const summaryRows = [
        ['Subtotal', formatMoney(invoice.subtotal_amount ?? invoice.total_amount), false],
        ['Additional Charges', formatMoney(invoice.additional_charges ?? 0), false],
        ['Deductions', `- ${formatMoney(invoice.deductions_amount ?? 0)}`, false],
        ['GST / Tax (Exempt)', formatMoney(0), false],
        ['Total Amount', formatMoney(invoice.total_amount), 'grand'],
        ['Amount Paid', formatMoney(invoice.paid_amount ?? 0), 'paid'],
        ['Outstanding Balance', formatMoney(invoice.balance_amount ?? 0), 'balance'],
      ];

      let ty = y;
      summaryRows.forEach(([label, val, style]) => {
        const rh = style === 'grand' || style === 'balance' ? 23 : 19;
        if (style === 'grand') {
          doc.rect(totX, ty, totW, rh).fill(forest);
          doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(10);
        } else if (style === 'balance') {
          const settled = Number(invoice.balance_amount ?? 0) <= 0;
          doc.rect(totX, ty, totW, rh).fill(settled ? '#e7f3eb' : '#fdf2dc');
          doc
            .fillColor(settled ? '#1f5c39' : '#96610a')
            .font('Helvetica-Bold')
            .fontSize(10);
        } else {
          doc.rect(totX, ty, totW, rh).strokeColor(border).stroke();
          doc
            .fillColor(style === 'paid' ? '#1f5c39' : '#17241c')
            .font(style === 'paid' ? 'Helvetica-Bold' : 'Helvetica')
            .fontSize(9);
        }
        doc.text(label, totX + 10, ty + 6);
        doc.text(val, totX + 10, ty + 6, { width: totW - 20, align: 'right' });
        ty += rh;
      });

      // Signature & Footer
      const footerY = Math.max(y + 135, ty + 30);
      if (settings.office_address) {
        doc
          .fillColor(muted)
          .font('Helvetica')
          .fontSize(8)
          .text(`Office: ${settings.office_address}`, left, footerY + 26, {
            width: 300,
          });
      }
      doc
        .fillColor(muted)
        .font('Helvetica')
        .fontSize(8)
        .text('This is a computer-generated invoice.', left, footerY + 12);

      doc
        .moveTo(left + pageWidth - 170, footerY + 20)
        .lineTo(left + pageWidth, footerY + 20)
        .strokeColor('#4b5a4f')
        .stroke();
      doc
        .fillColor('#4b5a4f')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text('Authorized Signature', left + pageWidth - 170, footerY + 25, {
          width: 170,
          align: 'center',
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
