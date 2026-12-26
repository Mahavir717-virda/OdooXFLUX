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
      doc.roundedRect(left, y, pageWidth, 160, 8).fillAndStroke(lightBg, border);
      const rows = [
        ['Farmer Name', payment.farmer_name || '-'],
        ['Village', payment.village_name || '-'],
        ['Invoice Number', payment.invoice_number || (payment.invoice_id ? `INV-${payment.invoice_id}` : '-')],
        ['Payment Date', formatDate(payment.payment_date)],
        ['Payment Method', String(payment.payment_method || '-').toUpperCase()],
        ['Transaction Ref / UTR', payment.transaction_id || '-'],
        ['Verification Status', String(payment.verification_status || 'verified').replace(/_/g, ' ').toUpperCase()],
        ['Recorded By', payment.recorded_by_name || '-'],
      ];

      rows.forEach(([k, v], i) => {
        const ry = y + 14 + i * 17;
        doc.fillColor(muted).font('Helvetica').fontSize(9.5).text(k, left + 16, ry);
        doc.fillColor('#17241c').font('Helvetica-Bold').fontSize(9.5).text(String(v), left + 200, ry, {
          width: pageWidth - 216,
          align: 'right',
        });
      });

      y += 178;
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
