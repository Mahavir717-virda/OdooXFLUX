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

export function generatePaymentReceiptPdfBuffer(payment, settings = {}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      const chunks = [];
      doc.on('data', (c) => chunks.push(c));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = 40;
      const pageWidth = doc.page.width - 80;
      const forest = '#143d28';
      const muted = '#5c6b60';
      const border = '#d5ded6';
      const lightBg = '#f4f6f1';

      const businessName = settings.business_name || 'Dharti Agri Rentals';
      const receiptNo = payment.receipt_number || `RCP-${payment.id}`;

      doc.rect(left, 36, pageWidth, 64).fill(forest);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(businessName, left + 16, 48);
      doc
        .fillColor('#d6eadb')
        .font('Helvetica')
        .fontSize(9.5)
        .text('Official Payment Receipt', left + 16, 73);

      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(16)
        .text('RECEIPT', left + 340, 48, { width: pageWidth - 356, align: 'right' });
      doc
        .fillColor('#d6eadb')
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .text(receiptNo, left + 340, 70, { width: pageWidth - 356, align: 'right' });

      let y = 122;
      const rows = [
        ['Farmer Name', payment.farmer_name || '-'],
        ['Village', payment.village_name || '-'],
        ['Invoice Number', payment.invoice_number || (payment.invoice_id ? `INV-${payment.invoice_id}` : '-')],
        ['Equipment', payment.equipment_name || '-'],
      ];

      const chargedUnit = String(payment.charged_unit || '').toLowerCase();
      const chargedQty =
        payment.charged_quantity !== null && payment.charged_quantity !== undefined
          ? Number(payment.charged_quantity)
          : null;
      const chargedRate =
        payment.charged_unit_rate !== null && payment.charged_unit_rate !== undefined
          ? Number(payment.charged_unit_rate)
          : null;
      const areaVal =
        payment.actual_area_acres ?? payment.planned_area_acres ?? null;
      const plannedArea =
        payment.planned_area_acres !== null && payment.planned_area_acres !== undefined
          ? Number(payment.planned_area_acres)
          : null;

      if (chargedUnit === 'acre' && chargedQty !== null) {
        const suffix =
          plannedArea !== null && Math.abs(plannedArea - chargedQty) > 0.005
            ? ` (of ${plannedArea.toFixed(2)} booked)`
            : '';
        rows.push(['Land Area Charged', `${chargedQty.toFixed(2)} acres${suffix}`]);
      } else if (areaVal !== null) {
        rows.push(['Land Area', `${Number(areaVal).toFixed(2)} acres`]);
      }

      if (chargedUnit === 'hour' && chargedQty !== null) {
        rows.push(['Hours Charged', `${chargedQty.toFixed(2)} hrs`]);
      } else if (chargedUnit === 'day' && chargedQty !== null) {
        rows.push(['Days Charged', `${chargedQty} ${chargedQty === 1 ? 'day' : 'days'}`]);
      }

      if (chargedRate !== null && chargedUnit) {
        rows.push(['Rate Applied', `${formatMoney(chargedRate)} / ${chargedUnit}`]);
      }
      if (chargedQty !== null && chargedRate !== null && chargedUnit) {
        const sub =
          payment.charged_subtotal !== null && payment.charged_subtotal !== undefined
            ? Number(payment.charged_subtotal)
            : chargedQty * chargedRate;
        rows.push([
          'Charge Calculation',
          `${chargedQty.toFixed(2)} ${chargedUnit} x ${formatMoney(chargedRate)} = ${formatMoney(sub)}`,
        ]);
      }
      if (payment.invoice_total !== null && payment.invoice_total !== undefined) {
        rows.push(['Invoice Total', formatMoney(payment.invoice_total)]);
      }

      rows.push(
        ['Payment Date', formatDate(payment.payment_date)],
        ['Payment Method', String(payment.payment_method || '-').toUpperCase()],
        ['Transaction Ref / UTR', payment.transaction_id || '-'],
        ['Verification Status', String(payment.verification_status || 'verified').replace(/_/g, ' ').toUpperCase()],
        ['Recorded By', payment.recorded_by_name || '-']
      );

      const cardHeight = rows.length * 17 + 22;
      doc.roundedRect(left, y, pageWidth, cardHeight, 8).fillAndStroke(lightBg, border);

      rows.forEach(([k, v], i) => {
        const ry = y + 14 + i * 17;
        doc.fillColor(muted).font('Helvetica').fontSize(9.5).text(k, left + 16, ry);
        doc.fillColor('#17241c').font('Helvetica-Bold').fontSize(9.5).text(String(v), left + 200, ry, {
          width: pageWidth - 216,
          align: 'right',
        });
      });

      y += cardHeight + 18;
      const isReversed = Boolean(payment.is_reversed || payment.verification_status === 'reversed');
      doc.roundedRect(left, y, pageWidth, 56, 8).fill(isReversed ? '#fdf2dc' : forest);
      doc
        .fillColor(isReversed ? '#96610a' : '#d6eadb')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(isReversed ? 'REVERSED AMOUNT' : 'AMOUNT RECEIVED', left + 18, y + 12);
      doc
        .fillColor(isReversed ? '#96610a' : '#ffffff')
        .font('Helvetica-Bold')
        .fontSize(22)
        .text(formatMoney(payment.amount), left + 18, y + 26, {
          width: pageWidth - 36,
          align: 'right',
        });

      y += 74;
      if (payment.notes) {
        doc.fillColor(muted).font('Helvetica').fontSize(9.5).text(`Notes: ${payment.notes}`, left, y, {
          width: pageWidth,
        });
        y += 22;
      }
      if (payment.reversal_reason) {
        doc
          .fillColor('#c2553f')
          .font('Helvetica-Bold')
          .fontSize(9.5)
          .text(`Reversal Reason: ${payment.reversal_reason}`, left, y, { width: pageWidth });
        y += 22;
      }

      doc
        .fillColor(muted)
        .font('Helvetica')
        .fontSize(8.5)
        .text(
          'This is a computer-generated payment receipt from ' + businessName + '.',
          left,
          y + 20
        );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
