import 'dotenv/config';
import pool from '../src/config/db.js';

const DEMO_TAG = '[DEMO_SEED]';

const RATE_BY_TYPE = {
  tractor: { label: 'Tractor + Rotavator', rate: 1000, unit: 'hour' },
  seed_drill: { label: 'Seed Drill', rate: 900, unit: 'acre' },
  combine_harvester: { label: 'Combine Harvester', rate: 2000, unit: 'acre' },
  straw_reaper: { label: 'Straw Reaper', rate: 800, unit: 'acre' },
  sprayer: { label: 'Battery Sprayers', rate: 300, unit: 'day' },
  water_pump: { label: 'Water Pumps', rate: 300, unit: 'day' },
};

const EQUIPMENT_CYCLE = [
  'tractor',
  'seed_drill',
  'combine_harvester',
  'tractor',
  'straw_reaper',
  'seed_drill',
  'tractor',
  'sprayer',
  'water_pump',
  'combine_harvester',
];

function addDays(dateStr, days) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Guard idempotency: skip if demo operational seed already ran
    const already = await client.query(
      'SELECT COUNT(*)::int AS c FROM bookings WHERE notes LIKE $1',
      [`%${DEMO_TAG}%`]
    );
    if (already.rows[0].c > 0) {
      console.log(`Demo operational data already seeded (${already.rows[0].c} bookings found). Skipping.`);
      await client.query('COMMIT');
      return;
    }

    const admin = (await client.query("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1")).rows[0];
    const adminId = admin?.id || null;

    const dummyFarmers = (
      await client.query(`
        SELECT f.id, f.village_id, f.land_area, u.name
        FROM farmers f
        JOIN users u ON u.id = f.user_id
        WHERE u.email LIKE '%@demo.dhartiagri.com'
        ORDER BY f.id
      `)
    ).rows;
    if (dummyFarmers.length < 100) {
      throw new Error('Run backend/db/seed_dummy_farmers.mjs first.');
    }

    const equipmentRows = (
      await client.query("SELECT id, name, code, equipment_type, meter_reading, status FROM equipment WHERE status <> 'retired' ORDER BY id")
    ).rows;
    const eqByType = {};
    for (const e of equipmentRows) {
      if (!eqByType[e.equipment_type]) eqByType[e.equipment_type] = [];
      eqByType[e.equipment_type].push(e);
    }

    const operators = (await client.query('SELECT id FROM operators ORDER BY id')).rows;
    const villages = (
      await client.query("SELECT id, name FROM villages WHERE name <> 'abc' ORDER BY id")
    ).rows;
    const spareParts = (await client.query('SELECT id FROM spare_parts ORDER BY id')).rows;

    // 1. Farmer Groups (8 groups + 64 members)
    const groupDefs = [
      'Anandpur Kisan Mandal',
      'Karamsad Krishi Sangh',
      'Borsad Soyabean Group',
      'Upleta Farmers Co-op',
      'Gondal Wheat Producers',
      'Jetpur Harvest Group',
      'Kheda Seed Collective',
      'Dhoraji Agro Society',
    ];
    let groupCount = 0;
    let groupMemberCount = 0;
    for (let g = 0; g < groupDefs.length; g += 1) {
      const v = villages[(g * 3) % villages.length];
      const existingG = (
        await client.query('SELECT id FROM farmer_groups WHERE name = $1', [groupDefs[g]])
      ).rows[0];
      const grp =
        existingG ||
        (
          await client.query(
            'INSERT INTO farmer_groups (name, village_id) VALUES ($1, $2) RETURNING id',
            [groupDefs[g], v.id]
          )
        ).rows[0];
      if (!existingG) groupCount += 1;

      for (let m = 0; m < 8; m += 1) {
        const farmer = dummyFarmers[(g * 20 + m) % dummyFarmers.length];
        const ins = await client.query(
          `INSERT INTO farmer_group_members (group_id, farmer_id)
           VALUES ($1, $2) ON CONFLICT DO NOTHING`,
          [grp.id, farmer.id]
        );
        groupMemberCount += ins.rowCount;
      }
    }

    // Track meter readings locally so completed work logs increment smoothly
    const meterMap = new Map(equipmentRows.map((e) => [e.id, Number(e.meter_reading || 0)]));

    // 2. Bookings (60 completed, 10 assigned, 15 pending, 5 cancelled = 90)
    let bookingsCreated = 0;
    let assignmentsCreated = 0;
    let workLogsCreated = 0;
    let invoicesCreated = 0;
    let paymentsCreated = 0;

    // 2a. 60 Completed Bookings across 2026-06-15 to 2026-12-24
    for (let i = 0; i < 60; i += 1) {
      const farmer = dummyFarmers[i * 17];
      const eqType = EQUIPMENT_CYCLE[i % EQUIPMENT_CYCLE.length];
      const catalog = RATE_BY_TYPE[eqType];
      const eqPool = eqByType[eqType] || eqByType.tractor;
      // Prefer healthy non-maintenance machine for clean history
      const eq = eqPool[i % eqPool.length];
      const op = operators[i % operators.length];

      const maxArea = Math.max(0.5, Number(farmer.land_area || 2.5));
      const bookedArea = Number(Math.min(maxArea, Math.max(0.5, (maxArea * (0.8 + (i % 3) * 0.1)))).toFixed(2));
      const actualArea = Number(Math.min(bookedArea, Math.max(0.5, bookedArea - (i % 5 === 0 ? 0.5 : 0))).toFixed(2));
      const reqDate = addDays('2026-06-15', i * 3); // ~180 days spread through Dec 2026
      const crop = reqDate < '2026-10-20' ? 'soybean' : 'wheat';
      const actualHours = Number((2.0 + (i % 6) * 1.0).toFixed(2)); // 2.0 - 7.0 hrs
      const startHour = 7 + (i % 4) * 2;
      const startTs = `${reqDate} ${String(startHour).padStart(2, '0')}:00:00`;
      const endTs = `${reqDate} ${String(Math.min(20, startHour + Math.ceil(actualHours) + 1)).padStart(2, '0')}:00:00`;

      const startMeter = Number((meterMap.get(eq.id) || 0).toFixed(2));
      const endMeter = Number((startMeter + actualHours).toFixed(2));
      meterMap.set(eq.id, endMeter);

      const bk = (
        await client.query(
          `INSERT INTO bookings (
             farmer_id, village_id, area_acres, equipment_type, crop,
             requested_date, status, notes, request_source
           ) VALUES ($1,$2,$3,$4,$5,$6,'completed',$7,'walk_in')
           RETURNING id`,
          [farmer.id, farmer.village_id, bookedArea, eqType, crop, reqDate, `${DEMO_TAG} Seasonal booking`]
        )
      ).rows[0];
      bookingsCreated += 1;

      await client.query(
        `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
         VALUES ($1,$2,$3,$4,$5,1)`,
        [bk.id, eqType, catalog.label, catalog.rate, catalog.unit]
      );

      await client.query(
        `INSERT INTO booking_assignments (booking_id, equipment_id, operator_id, start_time, end_time, travel_minutes, status)
         VALUES ($1,$2,$3,$4,$5,$6,'completed')`,
        [bk.id, eq.id, op.id, startTs, endTs, 20 + (i % 5) * 5]
      );
      assignmentsCreated += 1;

      await client.query(
        `INSERT INTO work_logs (
           booking_id, start_meter, end_meter, actual_hours, actual_area_acres,
           farmer_confirmed, completed_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [bk.id, startMeter, endMeter, actualHours, actualArea, i < 50, `${reqDate} 18:30:00`]
      );
      workLogsCreated += 1;

      // Calculate exact invoice total from pricing rules
      const qty =
        catalog.unit === 'acre' ? actualArea : catalog.unit === 'day' ? 1 : actualHours;
      const total = Number((qty * catalog.rate).toFixed(2));
      const invNo = `INV-DEMO-${String(i + 1).padStart(4, '0')}`;
      const dueDate = addDays(reqDate, 15);

      let paid = 0;
      let invStatus = 'unpaid';
      if (i < 38) {
        paid = total;
        invStatus = 'paid';
      } else if (i < 50) {
        paid = Number((total * 0.5).toFixed(2));
        invStatus = 'partial';
      } else if (i < 56) {
        paid = 0;
        invStatus = 'unpaid';
      } else {
        paid = 0;
        invStatus = 'overdue';
      }
      const balance = Number((total - paid).toFixed(2));
      const invDue = invStatus === 'overdue' ? '2026-12-10' : dueDate;
      const desc = `${eq.name} (${eqType}) rental service — farming machine hire (GST exempt)`;

      const inv = (
        await client.query(
          `INSERT INTO invoices (
             invoice_number, booking_id, subtotal_amount, additional_charges,
             deductions_amount, deposit_applied, total_amount, paid_amount,
             balance_amount, tax_amount, status, service_description, notes,
             invoice_date, due_date, finalized_at
           ) VALUES ($1,$2,$3,0,0,0,$3,$4,$5,0,$6,$7,$8,$9::date,$10::date,$9::timestamp)
           RETURNING id`,
          [invNo, bk.id, total, paid, balance, invStatus, desc, `${DEMO_TAG}`, reqDate, invDue]
        )
      ).rows[0];
      invoicesCreated += 1;

      await client.query(
        `INSERT INTO invoice_line_items (invoice_id, description, quantity, unit, unit_rate, amount)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [inv.id, desc, qty, catalog.unit, catalog.rate, total]
      );

      if (paid > 0) {
        const payDate = addDays(reqDate, i % 4);
        const rcpNo = `RCP-DEMO-${String(paymentsCreated + 1).padStart(4, '0')}`;
        await client.query(
          `INSERT INTO payments (
             invoice_id, amount, payment_method, payment_date, receipt_number,
             recorded_by, notes, verification_status, verified_by, verified_at,
             idempotency_key, collected_by_role, source
           ) VALUES ($1,$2,'cash',$3,$4,$5,$6,'verified',$5,$3::timestamp,$7,'admin','admin')`,
          [inv.id, paid, `${payDate} 12:00:00`, rcpNo, adminId, `${DEMO_TAG} Cash payment`, `demo-pay-${i + 1}`]
        );
        paymentsCreated += 1;
      }
    }

    // 2b. 10 Upcoming Assigned Bookings (2026-12-28 to 2027-01-01, zero overlaps!)
    const availOps = (await client.query("SELECT id FROM operators ORDER BY id")).rows;
    const availEqByType = {};
    for (const e of equipmentRows.filter((x) => x.status === 'available')) {
      if (!availEqByType[e.equipment_type]) availEqByType[e.equipment_type] = [];
      availEqByType[e.equipment_type].push(e);
    }
    const assignTypes = ['tractor', 'tractor', 'tractor', 'seed_drill', 'seed_drill', 'straw_reaper', 'straw_reaper', 'tractor', 'seed_drill', 'tractor'];
    for (let i = 0; i < 10; i += 1) {
      const farmer = dummyFarmers[1050 + i];
      const eqType = assignTypes[i];
      const catalog = RATE_BY_TYPE[eqType];
      const poolList = availEqByType[eqType] || equipmentRows;
      const eq = poolList[i % poolList.length];
      const op = availOps[i % availOps.length];
      const dayOffset = Math.floor(i / 2) + 1; // Dec 28..Jan 1
      const reqDate = addDays('2026-12-27', dayOffset);
      const startHour = i % 2 === 0 ? '07:00:00' : '13:00:00';
      const endHour = i % 2 === 0 ? '11:00:00' : '17:00:00';
      const area = Number(Math.min(Number(farmer.land_area || 2.5), 4.0).toFixed(2));

      const bk = (
        await client.query(
          `INSERT INTO bookings (
             farmer_id, village_id, area_acres, equipment_type, crop,
             requested_date, status, notes, request_source
           ) VALUES ($1,$2,$3,$4,'wheat',$5,'assigned',$6,'phone')
           RETURNING id`,
          [farmer.id, farmer.village_id, area, eqType, reqDate, `${DEMO_TAG} Scheduled dispatch`]
        )
      ).rows[0];
      bookingsCreated += 1;

      await client.query(
        `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
         VALUES ($1,$2,$3,$4,$5,1)`,
        [bk.id, eqType, catalog.label, catalog.rate, catalog.unit]
      );

      await client.query(
        `INSERT INTO booking_assignments (booking_id, equipment_id, operator_id, start_time, end_time, travel_minutes, status)
         VALUES ($1,$2,$3,$4,$5,30,'assigned')`,
        [bk.id, eq.id, op.id, `${reqDate} ${startHour}`, `${reqDate} ${endHour}`]
      );
      assignmentsCreated += 1;
    }

    // 2c. 15 Pending Bookings (including 3 priority approved)
    for (let i = 0; i < 15; i += 1) {
      const farmer = dummyFarmers[1100 + i * 3];
      const eqType = EQUIPMENT_CYCLE[i % EQUIPMENT_CYCLE.length];
      const catalog = RATE_BY_TYPE[eqType];
      const reqDate = addDays('2026-12-27', i % 7);
      const area = Number(Math.min(Number(farmer.land_area || 3.0), 4.5).toFixed(2));
      const isPriority = i < 3;
      const bk = (
        await client.query(
          `INSERT INTO bookings (
             farmer_id, village_id, area_acres, equipment_type, crop,
             requested_date, status, notes, request_source,
             priority_approved, priority_reason, priority_approved_by
           ) VALUES ($1,$2,$3,$4,'wheat',$5,'pending',$6,'walk_in',$7,$8,$9)
           RETURNING id`,
          [
            farmer.id,
            farmer.village_id,
            area,
            eqType,
            reqDate,
            `${DEMO_TAG} Pending request`,
            isPriority,
            isPriority ? 'Urgent harvest window before forecast rain' : null,
            isPriority ? adminId : null,
          ]
        )
      ).rows[0];
      bookingsCreated += 1;

      await client.query(
        `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
         VALUES ($1,$2,$3,$4,$5,1)`,
        [bk.id, eqType, catalog.label, catalog.rate, catalog.unit]
      );
    }

    // 2d. 5 Cancelled Bookings
    for (let i = 0; i < 5; i += 1) {
      const farmer = dummyFarmers[1160 + i];
      const eqType = EQUIPMENT_CYCLE[i];
      const catalog = RATE_BY_TYPE[eqType];
      const reqDate = addDays('2026-11-10', i * 7);
      const bk = (
        await client.query(
          `INSERT INTO bookings (
             farmer_id, village_id, area_acres, equipment_type, crop,
             requested_date, status, notes, request_source
           ) VALUES ($1,$2,$3,$4,'wheat',$5,'cancelled',$6,'walk_in')
           RETURNING id`,
          [farmer.id, farmer.village_id, 2.0, eqType, reqDate, `${DEMO_TAG} Cancelled by farmer`]
        )
      ).rows[0];
      bookingsCreated += 1;

      await client.query(
        `INSERT INTO booking_items (booking_id, equipment_type, label, unit_rate, billing_unit, quantity)
         VALUES ($1,$2,$3,$4,$5,1)`,
        [bk.id, eqType, catalog.label, catalog.rate, catalog.unit]
      );
    }

    // 3. Fuel Logs (45 entries across June-Dec 2026)
    const fuelEquip = equipmentRows.filter((e) =>
      ['tractor', 'combine_harvester', 'seed_drill', 'straw_reaper'].includes(e.equipment_type)
    );
    let fuelCount = 0;
    for (let i = 0; i < 45; i += 1) {
      const eq = fuelEquip[i % fuelEquip.length];
      const litres = Number((18 + (i % 7) * 7.5).toFixed(2));
      const price = Number((90.5 + (i % 4) * 1.25).toFixed(2));
      const totalCost = Number((litres * price).toFixed(2));
      const d = addDays('2026-06-18', i * 4);
      await client.query(
        `INSERT INTO fuel_logs (equipment_id, fuel_litres, price_per_litre, total_cost, date)
         VALUES ($1,$2,$3,$4,$5)`,
        [eq.id, litres, price, totalCost, d]
      );
      fuelCount += 1;
    }

    // 4. Maintenance (12 records + 6 spare parts usage)
    const mTypes = ['regular_service', 'inspection', 'repair', 'regular_service'];
    let maintCount = 0;
    for (let i = 0; i < 12; i += 1) {
      const eq = fuelEquip[(i + 2) % fuelEquip.length];
      const mDate = addDays('2026-07-05', i * 14);
      const meter = Number((meterMap.get(eq.id) || 0).toFixed(2));
      const nextService = i < 2 ? Math.max(10, meter + 30) : meter + 200; // 2 due soon
      const cost = 850 + (i % 5) * 650;
      const m = (
        await client.query(
          `INSERT INTO maintenance (
             equipment_id, maintenance_type, description, meter_reading,
             cost, maintenance_date, next_service_hours, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,'completed')
           RETURNING id`,
          [
            eq.id,
            mTypes[i % mTypes.length],
            `${DEMO_TAG} Scheduled ${mTypes[i % mTypes.length].replace('_', ' ')} check`,
            meter,
            cost,
            mDate,
            nextService,
          ]
        )
      ).rows[0];
      maintCount += 1;
      if (spareParts.length > 0 && i < 6) {
        await client.query(
          `INSERT INTO maintenance_parts (maintenance_id, spare_part_id, quantity_used)
           VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
          [m.id, spareParts[i % spareParts.length].id, 1 + (i % 2)]
        );
      }
    }

    // 5. Operator Payments / Wages (24 rows across all 10 operators)
    let wageCount = 0;
    for (let i = 0; i < 24; i += 1) {
      const op = operators[i % operators.length];
      const hrs = Number((6 + (i % 6) * 2).toFixed(2));
      const amt = Number((hrs * 180).toFixed(2));
      const pDate = addDays('2026-07-01', i * 7);
      const status = i < 20 ? 'paid' : 'pending';
      await client.query(
        `INSERT INTO operator_payments (operator_id, hours_worked, amount, payment_date, status)
         VALUES ($1,$2,$3,$4,$5)`,
        [op.id, hrs, amt, pDate, status]
      );
      wageCount += 1;
    }

    // 6. Rainfall Records (36 rows across 12 villages, monsoon Jun-Sep 2026)
    let rainCount = 0;
    for (let vIdx = 0; vIdx < 12; vIdx += 1) {
      const v = villages[vIdx];
      for (let r = 0; r < 3; r += 1) {
        const d = addDays('2026-06-20', vIdx * 3 + r * 20);
        const mm = Number((22 + ((vIdx * 7 + r * 19) % 58)).toFixed(1));
        await client.query(
          `INSERT INTO rainfall_records (village_id, rainfall_mm, recorded_date)
           VALUES ($1,$2,$3)`,
          [v.id, mm, d]
        );
        rainCount += 1;
      }
    }

    // 7. Subsidy Claims (4 claims on Combine Harvesters & Tractors)
    const subsidyEquip = [
      ...(eqByType.combine_harvester || []),
      ...(eqByType.tractor || []).slice(0, 2),
    ];
    const subStatuses = ['disbursed', 'approved', 'submitted', 'draft'];
    let subCount = 0;
    for (let i = 0; i < Math.min(4, subsidyEquip.length); i += 1) {
      const eq = subsidyEquip[i];
      const purchase = eq.equipment_type === 'combine_harvester' ? 2200000 : 850000;
      const pct = 40;
      const claimed = Math.round(purchase * 0.4);
      const st = subStatuses[i];
      await client.query(
        `INSERT INTO subsidy_claims (
           equipment_id, purchase_amount, subsidy_percentage, claimed_amount,
           approved_amount, amount_received, status, claim_date, application_reference
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          eq.id,
          purchase,
          pct,
          claimed,
          ['approved', 'disbursed'].includes(st) ? claimed : 0,
          st === 'disbursed' ? claimed : 0,
          st,
          addDays('2026-04-15', i * 45),
          `SUB-DEMO-2026-00${i + 1}`,
        ]
      );
      subCount += 1;
    }

    // 8. Tractor EMIs (12 rows: 8 paid + 4 pending)
    const emiTractors = (eqByType.tractor || []).slice(0, 3);
    let emiCount = 0;
    for (let t = 0; t < emiTractors.length; t += 1) {
      for (let m = 0; m < 4; m += 1) {
        const dueDate = addDays('2026-09-05', m * 30);
        const isPaid = m < 3 && !(t === 2 && m === 2);
        await client.query(
          `INSERT INTO tractor_emis (
             equipment_id, lender_name, emi_amount, due_date, status, paid_date,
             loan_reference, original_loan_amount, total_installments, principal_amount, interest_amount
           ) VALUES ($1,'SBI Agri Finance',18500,$2,$3,$4,$5,650000,48,14200,4300)`,
          [
            emiTractors[t].id,
            dueDate,
            isPaid ? 'paid' : 'pending',
            isPaid ? dueDate : null,
            `LOAN-DEMO-TR0${t + 1}`,
          ]
        );
        emiCount += 1;
      }
    }

    // 9. Operational Expenses (12 rows)
    const opExpDefs = [
      ['diesel', 12400, 'Bulk diesel barrel purchase'],
      ['maintenance', 4800, 'Hydraulic hose & seal kit'],
      ['spare_parts', 3600, 'Air & oil filters stock'],
      ['other', 8000, 'Implement yard monthly rent'],
      ['other', 5200, 'Fleet transport & towing'],
      ['maintenance', 2900, 'Welding & blade sharpening'],
    ];
    let expCount = 0;
    for (let i = 0; i < 12; i += 1) {
      const [cat, amt, desc] = opExpDefs[i % opExpDefs.length];
      await client.query(
        `INSERT INTO operational_expenses (
           category, amount, expense_date, equipment_id, description,
           recorded_by, payment_method, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,'cash',$7)`,
        [
          cat,
          amt,
          addDays('2026-06-25', i * 15),
          fuelEquip[i % fuelEquip.length].id,
          `${DEMO_TAG} ${desc}`,
          adminId,
          `${DEMO_TAG}`,
        ]
      );
      expCount += 1;
    }

    await client.query('COMMIT');

    console.log({
      groupCount,
      groupMemberCount,
      bookingsCreated,
      assignmentsCreated,
      workLogsCreated,
      invoicesCreated,
      paymentsCreated,
      fuelCount,
      maintCount,
      wageCount,
      rainCount,
      subCount,
      emiCount,
      expCount,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Seed operations failed:', err);
  process.exit(1);
});
