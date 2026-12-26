# Dharti Agri Rentals — Database Setup Guide

## Required Migration Sequence (Fresh Database)

Run these SQL files **in exact order** against an empty PostgreSQL database (e.g. `dharti_agri_rentals`):

1. `backend/db/schema.sql` *(base tables — **warning:** drops existing Dharti tables)*
2. `backend/db/migrations/002_booking_scheduling.sql`
3. `backend/db/migrations/003_work_tools_maintenance.sql`
4. `backend/db/migrations/004_finance_reporting.sql`
5. `backend/db/migrations/005_stage4_features.sql`
6. `backend/db/migrations/006_stabilization_fields.sql`
7. `backend/db/migrations/007_whatsapp_notifications.sql`
8. `backend/db/seed.sql` *(demo data & bcrypt-hashed demo accounts)*
9. `backend/db/migrations/010_fixed_fleet_and_operators.sql` *(fixed fleet counts & 10 operators)*
10. `backend/db/migrations/011_village_travel_times.sql` *(default symmetric village travel times)*

Migrations `002`–`007` use `IF NOT EXISTS` and `010`–`011` use `ON CONFLICT ... DO NOTHING`, so they can be safely re-run on existing databases without duplicate-table or duplicate-column errors.

### Using `psql`
```bash
psql -U postgres -d dharti_agri_rentals -f backend/db/schema.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/002_booking_scheduling.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/003_work_tools_maintenance.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/004_finance_reporting.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/005_stage4_features.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/006_stabilization_fields.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/007_whatsapp_notifications.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/seed.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/010_fixed_fleet_and_operators.sql
psql -U postgres -d dharti_agri_rentals -f backend/db/migrations/011_village_travel_times.sql
```

## Demo Accounts (Local Development / Hackathon Demo Only)

> Change all passwords before deploying to production.

| Role | Email | Phone | Password |
|---|---|---|---|
| Admin (Owner) | `admin@dhartiagri.com` | `9000000001` | `Admin@123` |
| Manager | `manager@dhartiagri.com` | `9000000002` | `Manager@123` |
| Operator | `vikram@operator.com` | `9000000201` | `Operator@123` |
| Operator | `ajay@operator.com` | `9000000202` | `Operator@123` |
| Operator | `deepak@operator.com` | `9000000203` | `Operator@123` |
| Operator | `raju@operator.com` | `9000000204` | `Operator@123` |
| Operator | `sandeep@operator.com` | `9000000205` | `Operator@123` |
| Operator | `manoj@operator.com` | `9000000206` | `Operator@123` |
| Operator | `karan@operator.com` | `9000000207` | `Operator@123` |
| Operator | `dinesh@operator.com` | `9000000208` | `Operator@123` |
| Operator | `suresh.op@operator.com` | `9000000209` | `Operator@123` |
| Operator | `prakash@operator.com` | `9000000210` | `Operator@123` |
| Farmer | `ramesh@farmer.com` | `9000000101` | `Farmer@123` |
| Farmer | `suresh@farmer.com` | `9000000102` | `Farmer@123` |
| Farmer | `mahesh@farmer.com` | `9000000103` | `Farmer@123` |
