// WhatsApp template definitions and message preview builders (Hindi & English).
// Keep message wording separate from Graph API transport logic so approved
// template names or copy can be updated easily in one place.

const EQUIPMENT_LABELS_HI = {
  tractor: 'ट्रैक्टर',
  seed_drill: 'सीड ड्रिल',
  combine_harvester: 'कंबाइन हार्वेस्टर',
  straw_reaper: 'स्ट्रॉ रीपर',
  rotavator: 'रोटावेटर',
  sprayer: 'स्प्रेयर',
  water_pump: 'वॉटर पंप',
};

const EQUIPMENT_LABELS_EN = {
  tractor: 'Tractor',
  seed_drill: 'Seed Drill',
  combine_harvester: 'Combine Harvester',
  straw_reaper: 'Straw Reaper',
  rotavator: 'Rotavator',
  sprayer: 'Sprayer',
  water_pump: 'Water Pump',
};

const STATUS_LABELS_HI = {
  pending: 'लंबित',
  confirmed: 'पुष्टि हो गई',
  assigned: 'आवंटित',
  in_progress: 'कार्य जारी',
  completed: 'पूर्ण',
  cancelled: 'रद्द',
};

function labelEquipment(type, lang) {
  const key = String(type || '').toLowerCase();
  if (lang === 'en') return EQUIPMENT_LABELS_EN[key] || type || 'Equipment';
  return EQUIPMENT_LABELS_HI[key] || type || 'मशीन';
}

function labelStatus(status, lang) {
  const key = String(status || '').toLowerCase();
  if (lang === 'en') return key || 'confirmed';
  return STATUS_LABELS_HI[key] || status || 'पुष्टि हो गई';
}

function money(val) {
  const n = Number(val ?? 0);
  return Number.isFinite(n) ? n.toFixed(2) : '0.00';
}

function safe(val, fallback = '-') {
  if (val === undefined || val === null || String(val).trim() === '') return fallback;
  return String(val).trim();
}

/**
 * Each template maps to a Meta-approved WhatsApp Business template name.
 * Parameter order MUST match {{1}}, {{2}}, ... in the template registered in
 * Meta WhatsApp Manager.
 */
export const WHATSAPP_TEMPLATES = {
  booking_confirmation: {
    templateName: 'dharti_booking_confirmed',
    build(data, lang = 'hi') {
      const equip = labelEquipment(data.equipment_type, lang);
      const status = labelStatus(data.status || 'confirmed', lang);
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.booking_id),
        equip,
        safe(data.village_name),
        safe(data.requested_date),
        status,
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, your booking (#${params[1]}) for ${params[2]} in ${params[3]} on ${params[4]} is ${params[5]}. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, आपकी ${params[2]} बुकिंग (#${params[1]}) गांव ${params[3]} में तारीख ${params[4]} के लिए ${params[5]}। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  equipment_assignment: {
    templateName: 'dharti_equipment_assigned',
    build(data, lang = 'hi') {
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.equipment_name),
        safe(data.operator_name, lang === 'en' ? 'To be confirmed' : 'जल्द सूचित किया जाएगा'),
        safe(data.booking_date),
        safe(data.expected_arrival_time, lang === 'en' ? 'As scheduled' : 'निर्धारित समय पर'),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, ${params[1]} with operator ${params[2]} is assigned for ${params[3]}. Expected arrival: ${params[4]}. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, आपकी बुकिंग के लिए मशीन ${params[1]} और ऑपरेटर ${params[2]} तारीख ${params[3]} को आवंटित हुए हैं। संभावित आगमन समय: ${params[4]}। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  booking_change: {
    templateName: 'dharti_booking_updated',
    build(data, lang = 'hi') {
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.booking_id),
        safe(data.change_summary, lang === 'en' ? 'Schedule updated' : 'बुकिंग विवरण अपडेट किया गया है'),
        safe(data.requested_date),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, your booking (#${params[1]}) has been updated: ${params[2]}. New date: ${params[3]}. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, आपकी बुकिंग (#${params[1]}) में बदलाव हुआ है: ${params[2]}। नई तारीख: ${params[3]}। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  work_completion: {
    templateName: 'dharti_work_completed',
    build(data, lang = 'hi') {
      const equip = labelEquipment(data.equipment_type, lang);
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.booking_id),
        equip,
        safe(data.completed_summary, lang === 'en' ? 'Completed' : 'पूर्ण'),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, work for booking (#${params[1]}, ${params[2]}) is complete (${params[3]}). Please confirm the work in your account. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, आपकी बुकिंग (#${params[1]}, ${params[2]}) का कार्य पूरा हो गया है (${params[3]})। कृपया ऐप में कार्य की पुष्टि करें। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  invoice_generated: {
    templateName: 'dharti_invoice_generated',
    build(data, lang = 'hi') {
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.invoice_id),
        safe(data.booking_id, '-'),
        money(data.total_amount),
        money(data.paid_amount),
        money(data.balance_amount),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, Invoice #${params[1]} (Booking #${params[2]}) generated. Total: ₹${params[3]}, Paid: ₹${params[4]}, Balance: ₹${params[5]}. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, बिल #${params[1]} (बुकिंग #${params[2]}) बन गया है। कुल राशि: ₹${params[3]}, जमा: ₹${params[4]}, शेष राशि: ₹${params[5]}। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  payment_reminder: {
    templateName: 'dharti_payment_reminder',
    build(data, lang = 'hi') {
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.invoice_id),
        money(data.balance_amount),
        safe(data.due_date, lang === 'en' ? 'at your earliest convenience' : 'शीघ्र'),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, gentle reminder: Invoice #${params[1]} has an outstanding balance of ₹${params[2]} (due: ${params[3]}). - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, याद दिलाया जाता है कि बिल #${params[1]} की शेष राशि ₹${params[2]} बाकी है (देय तिथि: ${params[3]})। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },

  machine_breakdown: {
    templateName: 'dharti_machine_breakdown',
    build(data, lang = 'hi') {
      const params = [
        safe(data.farmer_name, lang === 'en' ? 'Farmer' : 'किसान भाई'),
        safe(data.booking_id),
        safe(data.equipment_name),
        safe(data.requested_date),
      ];
      const text =
        lang === 'en'
          ? `Hello ${params[0]}, machine ${params[2]} assigned to your booking (#${params[1]}, ${params[3]}) had a breakdown. Our team will update your schedule shortly. - Dharti Agri Rentals`
          : `नमस्ते ${params[0]}, आपकी बुकिंग (#${params[1]}, तारीख ${params[3]}) के लिए तय मशीन ${params[2]} खराब हो गई है। हमारी टीम जल्द ही आपको नया समय बताएगी। - धरती एग्री रेंटल्स`;
      return { templateName: this.templateName, languageCode: lang, params, text };
    },
  },
};

export function buildWhatsAppMessage(eventType, data, languageCode = 'hi') {
  const def = WHATSAPP_TEMPLATES[eventType];
  if (!def) {
    throw new Error(`Unknown WhatsApp notification event: ${eventType}`);
  }
  const lang = languageCode === 'en' ? 'en' : 'hi';
  return def.build(data, lang);
}
