export const dashboardMockData = {
  summary: {
    income_today: 18500,
    income_this_week: 92400,
    income_this_season: 486000,
    outstanding_dues: 64200,
    total_equipment: 8,
    equipment_available: 5,
    equipment_under_maintenance: 1,
  },
  income_by_machine: [
    { id: 1, equipment_name: 'Mahindra 575 DI (TR-001)', income: 162000 },
    { id: 2, equipment_name: 'John Deere 5050D (TR-002)', income: 148000 },
    { id: 3, equipment_name: 'Kubota Harvester DC-68G (HV-001)', income: 112000 },
    { id: 4, equipment_name: 'Shaktiman Rotavator (RT-001)', income: 64000 },
  ],
  running_cost_by_machine: [
    { id: 1, equipment_name: 'Mahindra 575 DI (TR-001)', cost: 42500 },
    { id: 2, equipment_name: 'John Deere 5050D (TR-002)', cost: 38900 },
    { id: 3, equipment_name: 'Kubota Harvester DC-68G (HV-001)', cost: 31200 },
    { id: 4, equipment_name: 'Shaktiman Rotavator (RT-001)', cost: 14600 },
  ],
  equipment_utilization: [
    { id: 1, equipment_name: 'Mahindra 575 DI (TR-001)', utilization_percent: 82 },
    { id: 2, equipment_name: 'John Deere 5050D (TR-002)', utilization_percent: 76 },
    { id: 3, equipment_name: 'Kubota Harvester DC-68G (HV-001)', utilization_percent: 68 },
    { id: 4, equipment_name: 'Shaktiman Rotavator (RT-001)', utilization_percent: 54 },
  ],
  cash_vs_upi: [
    { label: 'UPI', value: 274000 },
    { label: 'Cash', value: 212000 },
  ],
  village_outstanding_dues: [
    { id: 1, village_name: 'Anandpur', outstanding_amount: 24500 },
    { id: 2, village_name: 'Kheda', outstanding_amount: 19200 },
    { id: 3, village_name: 'Vasna', outstanding_amount: 12500 },
    { id: 4, village_name: 'Borsad', outstanding_amount: 8000 },
  ],
  expenses: {
    fuel_expenses: 68400,
    maintenance_expenses: 27300,
    operator_wages: 31500,
  },
  subsidy_claims: [
    {
      id: 1,
      equipment_name: 'Kubota Harvester DC-68G',
      purchase_amount: 1850000,
      subsidy_percentage: 40,
      claimed_amount: 740000,
      claim_status: 'Submitted',
      claim_date: '2026-10-12',
    },
    {
      id: 2,
      equipment_name: 'John Deere 5050D',
      purchase_amount: 850000,
      subsidy_percentage: 35,
      claimed_amount: 297500,
      claim_status: 'Approved',
      claim_date: '2026-08-05',
    },
  ],
};
