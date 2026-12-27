import 'dotenv/config';
import bcrypt from 'bcrypt';
import pool from '../src/config/db.js';

const TARGET_TOTAL_VILLAGES = 40;
const DUMMY_FARMERS_COUNT = 1200;

const NEW_VILLAGES = [
  { name: 'Anandpur', district: 'Anand', taluka: 'Anand', pincode: '388001', distance_km: 8.5 },
  { name: 'Karamsad', district: 'Anand', taluka: 'Anand', pincode: '388325', distance_km: 6.2 },
  { name: 'Vallabh Vidyanagar', district: 'Anand', taluka: 'Anand', pincode: '388120', distance_km: 7.0 },
  { name: 'Sojitra', district: 'Anand', taluka: 'Sojitra', pincode: '387240', distance_km: 19.4 },
  { name: 'Petlad', district: 'Anand', taluka: 'Petlad', pincode: '388450', distance_km: 16.8 },
  { name: 'Tarapur', district: 'Anand', taluka: 'Tarapur', pincode: '388180', distance_km: 27.5 },
  { name: 'Khambhat', district: 'Anand', taluka: 'Khambhat', pincode: '388620', distance_km: 34.0 },
  { name: 'Umreth', district: 'Anand', taluka: 'Umreth', pincode: '388220', distance_km: 21.3 },
  { name: 'Anklav', district: 'Anand', taluka: 'Anklav', pincode: '388510', distance_km: 18.0 },
  { name: 'Dharmaj', district: 'Anand', taluka: 'Petlad', pincode: '388430', distance_km: 22.1 },
  { name: 'Nadiad', district: 'Kheda', taluka: 'Nadiad', pincode: '387001', distance_km: 20.5 },
  { name: 'Matar', district: 'Kheda', taluka: 'Matar', pincode: '387530', distance_km: 29.8 },
  { name: 'Mehmedabad', district: 'Kheda', taluka: 'Mehmedabad', pincode: '387130', distance_km: 33.2 },
  { name: 'Kapadvanj', district: 'Kheda', taluka: 'Kapadvanj', pincode: '387620', distance_km: 41.0 },
  { name: 'Thasra', district: 'Kheda', taluka: 'Thasra', pincode: '388250', distance_km: 36.4 },
  { name: 'Mahudha', district: 'Kheda', taluka: 'Mahudha', pincode: '387335', distance_km: 25.0 },
  { name: 'Kathlal', district: 'Kheda', taluka: 'Kathlal', pincode: '387630', distance_km: 38.6 },
  { name: 'Gondal', district: 'Rajkot', taluka: 'Gondal', pincode: '360311', distance_km: 28.0 },
  { name: 'Jetpur', district: 'Rajkot', taluka: 'Jetpur', pincode: '360370', distance_km: 24.5 },
  { name: 'Dhoraji', district: 'Rajkot', taluka: 'Dhoraji', pincode: '360410', distance_km: 19.2 },
  { name: 'Jasdan', district: 'Rajkot', taluka: 'Jasdan', pincode: '360050', distance_km: 39.0 },
  { name: 'Lodhika', district: 'Rajkot', taluka: 'Lodhika', pincode: '360035', distance_km: 31.4 },
  { name: 'Kotda Sangani', district: 'Rajkot', taluka: 'Kotda Sangani', pincode: '360030', distance_km: 32.7 },
  { name: 'Vanthali', district: 'Junagadh', taluka: 'Vanthali', pincode: '362610', distance_km: 26.8 },
  { name: 'Keshod', district: 'Junagadh', taluka: 'Keshod', pincode: '362220', distance_km: 35.1 },
  { name: 'Manavadar', district: 'Junagadh', taluka: 'Manavadar', pincode: '362630', distance_km: 29.0 },
  { name: 'Bhesan', district: 'Junagadh', taluka: 'Bhesan', pincode: '362020', distance_km: 27.9 },
  { name: 'Visavadar', district: 'Junagadh', taluka: 'Visavadar', pincode: '362130', distance_km: 42.3 },
  { name: 'Mendarda', district: 'Junagadh', taluka: 'Mendarda', pincode: '362260', distance_km: 37.2 },
  { name: 'Bagasara', district: 'Amreli', taluka: 'Bagasara', pincode: '365440', distance_km: 30.5 },
  { name: 'Dhari', district: 'Amreli', taluka: 'Dhari', pincode: '365640', distance_km: 44.0 },
  { name: 'Lathi', district: 'Amreli', taluka: 'Lathi', pincode: '365430', distance_km: 28.6 },
  { name: 'Babra', district: 'Amreli', taluka: 'Babra', pincode: '365421', distance_km: 33.9 },
  { name: 'Kunkavav', district: 'Amreli', taluka: 'Kunkavav', pincode: '365450', distance_km: 24.8 },
  { name: 'Vadia', district: 'Amreli', taluka: 'Kunkavav', pincode: '365480', distance_km: 22.4 },
];

const FIRST_NAMES = [
  'Ramesh', 'Suresh', 'Mahesh', 'Dinesh', 'Rajesh', 'Mukesh', 'Paresh', 'Naresh',
  'Hitesh', 'Jitesh', 'Kirit', 'Bharat', 'Ashok', 'Vinod', 'Prakash', 'Kishore',
  'Gopal', 'Mohan', 'Shyam', 'Bhavesh', 'Nitin', 'Yogesh', 'Rakesh', 'Sanjay',
  'Vijay', 'Ajay', 'Manoj', 'Deepak', 'Pankaj', 'Kamlesh', 'Harish', 'Satish',
  'Girish', 'Lalit', 'Arvind', 'Devendra', 'Jitendra', 'Narendra', 'Ravindra', 'Mahendra',
  'Savita', 'Geeta', 'Meena', 'Rekha', 'Sunita', 'Anita', 'Kiran', 'Bhavna',
  'Komal', 'Seema', 'Hansa', 'Lata', 'Manju', 'Pushpa', 'Sharda', 'Usha',
  'Dilip', 'Pravin', 'Ghanshyam', 'Jagdish',
];

const LAST_NAMES = [
  'Patel', 'Desai', 'Parmar', 'Solanki', 'Vaghela', 'Chauhan', 'Rathod', 'Jadeja',
  'Makwana', 'Gohel', 'Vadher', 'Chavda', 'Bhatt', 'Joshi', 'Prajapati', 'Thakor',
  'Raval', 'Barot', 'Vala', 'Koli', 'Ahir', 'Rabari', 'Bharwad', 'Mer',
  'Dodiya', 'Zala', 'Gohil', 'Sodha', 'Tank', 'Mistry',
];

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Ensure 40 total villages exist (keeping all existing villages untouched)
    const existingRes = await client.query('SELECT id, name FROM villages ORDER BY id');
    let villages = existingRes.rows;

    for (const v of NEW_VILLAGES) {
      if (villages.length >= TARGET_TOTAL_VILLAGES) break;
      const ins = await client.query(
        `INSERT INTO villages (name, district, taluka, pincode, distance_km)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (name) DO NOTHING
         RETURNING id, name`,
        [v.name, v.district, v.taluka, v.pincode, v.distance_km]
      );
      if (ins.rows[0]) {
        villages.push(ins.rows[0]);
      }
    }

    villages = (await client.query('SELECT id, name FROM villages ORDER BY id')).rows;
    console.log(`Total villages ready: ${villages.length}`);

    // 2. Hash demo password once for fast bulk insert
    const passwordHash = await bcrypt.hash('Farmer@123', 10);

    // 3. Bulk insert 1,200 dummy small farmers evenly across the villages
    const batchSize = 100;
    let insertedUsers = 0;
    let insertedFarmers = 0;

    for (let offset = 0; offset < DUMMY_FARMERS_COUNT; offset += batchSize) {
      const count = Math.min(batchSize, DUMMY_FARMERS_COUNT - offset);
      const userValues = [];
      const userParams = [];

      for (let i = 0; i < count; i += 1) {
        const idx = offset + i + 1;
        const first = FIRST_NAMES[(idx * 7) % FIRST_NAMES.length];
        const last = LAST_NAMES[(idx * 11 + Math.floor(idx / 60)) % LAST_NAMES.length];
        const name = `${first} ${last}`;
        const email = `farmer${String(idx).padStart(4, '0')}@demo.dhartiagri.com`;
        const phone = String(9820000000 + idx);
        const base = i * 4;
        userValues.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, 'farmer', TRUE)`);
        userParams.push(name, email, phone, passwordHash);
      }

      const uRes = await client.query(
        `INSERT INTO users (name, email, phone, password, role, is_active)
         VALUES ${userValues.join(', ')}
         ON CONFLICT (email) DO NOTHING
         RETURNING id, email`,
        userParams
      );
      insertedUsers += uRes.rowCount;

      if (uRes.rows.length > 0) {
        const farmerValues = [];
        const farmerParams = [];
        uRes.rows.forEach((u, rowIdx) => {
          const match = u.email.match(/farmer(\d+)@/);
          const idx = match ? Number(match[1]) : offset + rowIdx + 1;
          const village = villages[(idx - 1) % villages.length];
          // Small farmer land area: 0.75 to 4.95 acres (deterministic spread)
          const landArea = Number((0.75 + ((idx * 13) % 421) / 100).toFixed(2));
          const address = `Ward ${(idx % 8) + 1}, ${village.name}`;
          const base = rowIdx * 4;
          farmerValues.push(
            `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, 'active', FALSE, 'hi')`
          );
          farmerParams.push(u.id, village.id, address, landArea);
        });

        const fRes = await client.query(
          `INSERT INTO farmers (user_id, village_id, address, land_area, status, whatsapp_opt_in, preferred_language)
           VALUES ${farmerValues.join(', ')}
           ON CONFLICT (user_id) DO NOTHING`,
          farmerParams
        );
        insertedFarmers += fRes.rowCount;
      }
    }

    // 4. Populate missing symmetric village_travel_times across all 40 villages
    const ttRes = await client.query(`
      INSERT INTO village_travel_times (from_village_id, to_village_id, travel_minutes)
      SELECT v1.id, v2.id,
             15 + ((LEAST(v1.id, v2.id) * 7 + GREATEST(v1.id, v2.id) * 13) % 56)
      FROM villages v1
      CROSS JOIN villages v2
      WHERE v1.id <> v2.id
      ON CONFLICT (from_village_id, to_village_id) DO NOTHING
    `);

    await client.query('COMMIT');

    const totals = (
      await pool.query(`
        SELECT
          (SELECT COUNT(*)::int FROM villages) AS total_villages,
          (SELECT COUNT(*)::int FROM farmers) AS total_farmers,
          (SELECT COUNT(*)::int FROM users WHERE email LIKE '%@demo.dhartiagri.com') AS dummy_farmers,
          (SELECT COUNT(*)::int FROM village_travel_times) AS total_travel_routes,
          (SELECT ROUND(AVG(land_area), 2) FROM farmers f JOIN users u ON u.id = f.user_id WHERE u.email LIKE '%@demo.dhartiagri.com') AS avg_dummy_land_acres
      `)
    ).rows[0];

    console.log({
      insertedUsers,
      insertedFarmers,
      insertedTravelRoutes: ttRes.rowCount,
      ...totals,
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
  console.error('Seed failed:', err);
  process.exit(1);
});
