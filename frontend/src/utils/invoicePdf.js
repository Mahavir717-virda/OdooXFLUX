import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Captures the rendered invoice DOM element (.inv-sheet) at high DPI
 * and saves it as a pixel-perfect A4 PDF matching the on-screen invoice.
 */
export async function downloadInvoiceElementPdf(element, filename = 'invoice.pdf') {
  if (!element) {
    throw new Error('Invoice preview is not ready to export yet.');
  }

  // Ensure web fonts (including the cursive signature font) are fully loaded
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }

  // Replace signature <input> visually during capture so html2canvas renders cursive font cleanly
  const signInput = element.querySelector('#inv-signature-input');
  let tempSpan = null;
  let prevDisplay = '';

  if (signInput) {
    tempSpan = document.createElement('div');
    const cs = window.getComputedStyle(signInput);
    tempSpan.textContent = signInput.value || '';
    tempSpan.style.fontFamily = cs.fontFamily;
    tempSpan.style.fontSize = cs.fontSize;
    tempSpan.style.fontStyle = cs.fontStyle;
    tempSpan.style.fontWeight = cs.fontWeight;
    tempSpan.style.color = cs.color;
    tempSpan.style.textAlign = 'center';
    tempSpan.style.lineHeight = cs.lineHeight;
    tempSpan.style.transform = cs.transform;
    tempSpan.style.padding = '6px 8px 2px';
    tempSpan.style.minHeight = '44px';

    prevDisplay = signInput.style.display;
    signInput.style.display = 'none';
    signInput.parentNode.insertBefore(tempSpan, signInput);
  }

  try {
    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
      windowWidth: Math.max(element.scrollWidth, 820),
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 10;
    const printableWidth = pageWidth - margin * 2;
    const imgHeight = (canvas.height * printableWidth) / canvas.width;

    if (imgHeight <= pageHeight - margin * 2) {
      pdf.addImage(imgData, 'PNG', margin, margin, printableWidth, imgHeight, undefined, 'FAST');
    } else {
      // Scale cleanly to fit one single crisp A4 page if slightly taller
      const scaledHeight = pageHeight - margin * 2;
      const scaledWidth = (canvas.width * scaledHeight) / canvas.height;
      const offsetX = (pageWidth - scaledWidth) / 2;
      pdf.addImage(imgData, 'PNG', offsetX, margin, scaledWidth, scaledHeight, undefined, 'FAST');
    }

    pdf.save(filename);
  } finally {
    if (signInput) {
      signInput.style.display = prevDisplay;
    }
    if (tempSpan && tempSpan.parentNode) {
      tempSpan.parentNode.removeChild(tempSpan);
    }
  }
}
