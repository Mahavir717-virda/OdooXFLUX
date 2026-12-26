export const invoicesMockData = [
  {
    id: 1,
    invoice_number: 'INV-2026-001',
    farmer_id: 4,
    farmer_name: 'Kiranben Shah',
    booking_id: 104,
    booking_code: 'BK-1004',
    equipment_name: 'Dasmesh Seed Drill',
    invoice_date: '2026-12-22',
    actual_hours: 5.5,
    actual_acres: 6.0,
    rental_rate: 550,
    rate_unit: 'acre',
    late_fee: 0,
    damage_deduction: 0,
    tax_amount: 0,
    total_amount: 3300,
    paid_amount: 3300,
    balance_amount: 0,
    status: 'Paid',
    items: [
      { id: 1, description: 'Soybean Sowing — Dasmesh Seed Drill', hours: 5.5, acres: 6.0, rate: 550, amount: 3300 },
    ],
  },
  {
    id: 2,
    invoice_number: 'INV-2026-002',
    farmer_id: 1,
    farmer_name: 'Rameshbhai Patel',
    booking_id: 101,
    booking_code: 'BK-1001',
    equipment_name: 'Mahindra 575 DI',
    invoice_date: '2026-12-24',
    actual_hours: 4.0,
    actual_acres: 4.5,
    rental_rate: 800,
    rate_unit: 'hour',
    late_fee: 0,
    damage_deduction: 0,
    tax_amount: 0,
    total_amount: 3200,
    paid_amount: 1500,
    balance_amount: 1700,
    status: 'Partial',
    items: [
      { id: 1, description: 'Ploughing — Mahindra 575 DI', hours: 4.0, acres: 4.5, rate: 800, amount: 3200 },
    ],
  },
  {
    id: 3,
    invoice_number: 'INV-2026-003',
    farmer_id: 2,
    farmer_name: 'Maheshbhai Desai',
    booking_id: 102,
    booking_code: 'BK-1002',
    equipment_name: 'Kubota Harvester DC-68G',
    invoice_date: '2026-12-25',
    actual_hours: 8.0,
    actual_acres: 12.0,
    rental_rate: 1650,
    rate_unit: 'acre',
    late_fee: 0,
    damage_deduction: 0,
    tax_amount: 0,
    total_amount: 19800,
    paid_amount: 0,
    balance_amount: 19800,
    status: 'Unpaid',
    items: [
      { id: 1, description: 'Wheat Harvesting (Group Rate)', hours: 8.0, acres: 12.0, rate: 1650, amount: 19800 },
    ],
  },
];

export const paymentsMockData = [
  {
    id: 1,
    receipt_number: 'RCP-501',
    invoice_id: 1,
    invoice_number: 'INV-2026-001',
    farmer_name: 'Kiranben Shah',
    payment_method: 'UPI',
    transaction_reference: 'UPI43591288310',
    payment_date: '2026-12-22',
    amount: 3300,
  },
  {
    id: 2,
    receipt_number: 'RCP-502',
    invoice_id: 2,
    invoice_number: 'INV-2026-002',
    farmer_name: 'Rameshbhai Patel',
    payment_method: 'cash',
    transaction_reference: 'CASH-2412',
    payment_date: '2026-12-24',
    amount: 1500,
  },
];

export const outstandingDuesMockData = [
  { id: 1, farmer_name: 'Maheshbhai Desai', village_name: 'Kheda', unpaid_invoices: 1, outstanding_amount: 19800 },
  { id: 2, farmer_name: 'Rameshbhai Patel', village_name: 'Anandpur', unpaid_invoices: 1, outstanding_amount: 1700 },
];

export const wagesMockData = [
  { id: 1, operator_id: 1, operator_name: 'Vijaybhai Solanki', hours_worked: 42, amount_payable: 6300, amount_paid: 4000, status: 'Partial' },
  { id: 2, operator_id: 2, operator_name: 'Dipakbhai Rathod', hours_worked: 36, amount_payable: 5400, amount_paid: 5400, status: 'Paid' },
  { id: 3, operator_id: 3, operator_name: 'Sanjaybhai Chauhan', hours_worked: 20, amount_payable: 3000, amount_paid: 0, status: 'Unpaid' },
];

export const wageHistoryMockData = [
  { id: 1, operator_name: 'Dipakbhai Rathod', payment_date: '2026-12-20', payment_method: 'UPI', reference: 'UPI-WAGE-881', amount: 5400 },
  { id: 2, operator_name: 'Vijaybhai Solanki', payment_date: '2026-12-22', payment_method: 'cash', reference: 'CASH-WAGE-12', amount: 4000 },
];

export const subsidiesMockData = [
  {
    id: 1,
    equipment_id: 3,
    equipment_name: 'Kubota Harvester DC-68G',
    purchase_amount: 1850000,
    subsidy_percentage: 40,
    claimed_amount: 740000,
    claim_status: 'Submitted',
    claim_date: '2026-10-12',
  },
  {
    id: 2,
    equipment_id: 2,
    equipment_name: 'John Deere 5050D',
    purchase_amount: 850000,
    subsidy_percentage: 35,
    claimed_amount: 297500,
    claim_status: 'Approved',
    claim_date: '2026-08-05',
  },
];
