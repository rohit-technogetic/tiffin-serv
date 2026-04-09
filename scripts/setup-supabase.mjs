import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { Client } from "pg";

const rootDir = process.cwd();
const migrationsDir = path.join(rootDir, "supabase", "migrations");
const connectionString = process.env.SUPABASE_DB_URL;

if (!connectionString) {
  console.error("Missing SUPABASE_DB_URL environment variable.");
  console.error("Example: SUPABASE_DB_URL=postgresql://postgres:password@db.<ref>.supabase.co:5432/postgres");
  process.exit(1);
}

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false }
  });

  await client.connect();
  console.log("Connected to Supabase database.");

  const migrationFiles = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  for (const migrationFile of migrationFiles) {
    const migrationPath = path.join(migrationsDir, migrationFile);
    const sql = await fs.readFile(migrationPath, "utf8");
    console.log(`Applying migration: ${migrationFile}`);
    await client.query("begin");
    try {
      await client.query(sql);
      await client.query("commit");
      console.log(`Applied: ${migrationFile}`);
    } catch (error) {
      await client.query("rollback");
      console.error(`Failed migration: ${migrationFile}`);
      throw error;
    }
  }

  console.log("Seeding base plans and pricing...");
  await client.query("begin");
  try {
    await client.query(`
      insert into plans (plan_type, display_name, description, is_active)
      values
        ('starter', 'Starter Plan', 'Light meal plan', true),
        ('regular', 'Regular Plan', 'Most popular meal plan', true),
        ('family', 'Family Plan', 'Shared family meal plan', true),
        ('one_time', 'One Time Meal', 'Single meal purchase', true)
      on conflict (plan_type) do update
      set display_name = excluded.display_name,
          description = excluded.description,
          is_active = excluded.is_active;
    `);

    await client.query(`
      insert into plan_pricing (plan_id, plan_type, price_inr, meal_count, duration_days, is_active, effective_from)
      select id, 'starter', 1499, 20, 30, true, current_date
      from plans where plan_type = 'starter'
      on conflict do nothing;
    `);

    await client.query(`
      insert into plan_pricing (plan_id, plan_type, price_inr, meal_count, duration_days, is_active, effective_from)
      select id, 'regular', 2499, 40, 30, true, current_date
      from plans where plan_type = 'regular'
      on conflict do nothing;
    `);

    await client.query(`
      insert into plan_pricing (plan_id, plan_type, price_inr, meal_count, duration_days, is_active, effective_from)
      select id, 'family', 4499, 80, 30, true, current_date
      from plans where plan_type = 'family'
      on conflict do nothing;
    `);

    await client.query(`
      insert into plan_pricing (plan_id, plan_type, price_inr, meal_count, duration_days, is_active, effective_from)
      select id, 'one_time', 149, 1, 1, true, current_date
      from plans where plan_type = 'one_time'
      on conflict do nothing;
    `);

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    await client.end();
  }

  console.log("Supabase setup complete: migrations + seed data applied.");
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
