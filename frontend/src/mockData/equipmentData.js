export const equipmentMockData = [
  {
    id: 1,
    code: 'TR-001',
    name: 'Mahindra 575 DI',
    type: 'Tractor',
    model: '45 HP',
    rental_rate: 800,
    rate_unit: 'hour',
    status: 'Available',
    meter_reading: 1245.5,
  },
  {
    id: 2,
    code: 'TR-002',
    name: 'John Deere 5050D',
    type: 'Tractor',
    model: '50 HP',
    rental_rate: 900,
    rate_unit: 'hour',
    status: 'Rented',
    meter_reading: 980.2,
  },
  {
    id: 3,
    code: 'HV-001',
    name: 'Kubota Harvester DC-68G',
    type: 'Harvester',
    model: '68 HP',
    rental_rate: 1800,
    rate_unit: 'acre',
    status: 'Available',
    meter_reading: 640.0,
  },
  {
    id: 4,
    code: 'RT-001',
    name: 'Shaktiman Rotavator 6ft',
    type: 'Rotavator',
    model: '6 Feet',
    rental_rate: 650,
    rate_unit: 'acre',
    status: 'Maintenance',
    meter_reading: 412.8,
  },
  {
    id: 5,
    code: 'SD-001',
    name: 'Dasmesh Seed Drill',
    type: 'Seed Drill',
    model: '9 Tyne',
    rental_rate: 550,
    rate_unit: 'acre',
    status: 'Available',
    meter_reading: 210.0,
  },
];

export const operatorsMockData = [
  {
    id: 1,
    name: 'Vijaybhai Solanki',
    phone: '9824011122',
    email: 'operator@dhartiagri.com',
    license_number: 'GJ-23-2021-00451',
    skills: 'Tractor, Rotavator, Seed Drill',
    availability_status: 'Available',
  },
  {
    id: 2,
    name: 'Dipakbhai Rathod',
    phone: '9824033344',
    email: 'dipak@dhartiagri.com',
    license_number: 'GJ-23-2019-00819',
    skills: 'Harvester, Tractor',
    availability_status: 'Assigned',
  },
  {
    id: 3,
    name: 'Sanjaybhai Chauhan',
    phone: '9824055566',
    email: '',
    license_number: 'GJ-23-2022-00192',
    skills: 'Tractor, Sprayer',
    availability_status: 'Available',
  },
];

export const toolsMockData = [
  { id: 1, name: 'Power Sprayer 20L', category: 'Sprayer', daily_rate: 200, condition: 'Good', status: 'Available' },
  { id: 2, name: 'Manual Seed Planter', category: 'Planter', daily_rate: 150, condition: 'Good', status: 'Available' },
  { id: 3, name: 'Brush Cutter', category: 'Trimmer', daily_rate: 300, condition: 'Fair', status: 'Rented' },
  { id: 4, name: 'Soil Auger', category: 'Digging', daily_rate: 250, condition: 'Good', status: 'Available' },
];

export const maintenanceMockData = [
  {
    id: 1,
    equipment_id: 4,
    equipment_name: 'Shaktiman Rotavator 6ft',
    service_type: 'Repair',
    engine_hour_reading: 412.8,
    next_service_threshold: 500,
    cost: 4200,
    service_date: '2026-12-24',
    status: 'In Progress',
    description: 'Blade replacement and gearbox oil seal check.',
  },
  {
    id: 2,
    equipment_id: 1,
    equipment_name: 'Mahindra 575 DI',
    service_type: 'Oil Change',
    engine_hour_reading: 1200,
    next_service_threshold: 1450,
    cost: 3500,
    service_date: '2026-12-10',
    status: 'Completed',
    description: 'Routine 250-hour engine oil and filter service.',
  },
];

export const maintenanceAlertsMockData = {
  under_maintenance: [
    { id: 4, equipment_name: 'Shaktiman Rotavator 6ft', status: 'In Progress' },
  ],
  upcoming_services: [
    { id: 2, equipment_name: 'John Deere 5050D', next_service_threshold: 1000 },
  ],
  breakdowns: [
    { id: 1, equipment_name: 'Shaktiman Rotavator 6ft', description: 'Gearbox oil seal leak' },
  ],
  affected_bookings: [
    {
      id: 103,
      booking_code: 'BK-1003',
      farmer_name: 'Sureshbhai Parmar',
      equipment_name: 'Shaktiman Rotavator 6ft',
      requested_date: '2026-12-27',
      status: 'Waiting',
    },
  ],
};

export const sparePartsMockData = [
  { id: 1, part_code: 'SP-01', name: 'Engine Oil Filter', category: 'Filter', quantity: 3, min_stock: 5, unit: 'pcs', unit_price: 420 },
  { id: 2, part_code: 'SP-02', name: 'Rotavator Blade (L-Type)', category: 'Blade', quantity: 18, min_stock: 10, unit: 'pcs', unit_price: 260 },
  { id: 3, part_code: 'SP-03', name: 'Hydraulic Oil 20L', category: 'Oil', quantity: 2, min_stock: 4, unit: 'cans', unit_price: 3800 },
  { id: 4, part_code: 'SP-04', name: 'Fan Belt', category: 'Belt', quantity: 8, min_stock: 4, unit: 'pcs', unit_price: 310 },
];
