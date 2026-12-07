import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import pg from "pg";
import { E2E_ENV } from "../../playwright.config";

export type Role = "CUSTOMER" | "DRIVER" | "ADMIN";

export interface SeedUser {
  key: "admin" | "priya" | "arjun" | "rahul" | "sunita";
  name: string;
  email: string;
  role: Role;
  vehicle: string | null;
}

/** The only accounts that exist at the start of every test. No rides. */
export const USERS: Record<SeedUser["key"], SeedUser> = {
  admin: { key: "admin", name: "Ananya Rao", email: "admin@meridianfleet.test", role: "ADMIN", vehicle: null },
  priya: { key: "priya", name: "Priya Menon", email: "priya@meridianfleet.test", role: "CUSTOMER", vehicle: null },
  arjun: { key: "arjun", name: "Arjun Shetty", email: "arjun@meridianfleet.test", role: "CUSTOMER", vehicle: null },
  rahul: { key: "rahul", name: "Rahul Verma", email: "rahul@meridianfleet.test", role: "DRIVER", vehicle: "MH 01 AB 4412 · Toyota Etios" },
  sunita: { key: "sunita", name: "Sunita Kaur", email: "sunita@meridianfleet.test", role: "DRIVER", vehicle: "MH 02 CD 7781 · Maruti Dzire" },
};

export const PASSWORD = E2E_ENV.SEED_PASSWORD;

let hash: string | undefined;
let pool: pg.Pool | undefined;

function db(): pg.Pool {
  pool ??= new pg.Pool({ connectionString: E2E_ENV.DATABASE_URL, max: 2 });
  return pool;
}

/**
 * Empties every table and inserts the fixed users. Called before each test, so no test
 * depends on another's leftovers and the run order never matters.
 */
export async function resetDatabase(): Promise<void> {
  hash ??= await bcrypt.hash(PASSWORD, 10);
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    await client.query("TRUNCATE ride_status_history, rides, users CASCADE");
    await client.query("ALTER SEQUENCE ride_reference_seq RESTART WITH 1001");
    for (const u of Object.values(USERS)) {
      await client.query(
        "INSERT INTO users (id, name, email, password_hash, role, vehicle) VALUES ($1, $2, $3, $4, $5, $6)",
        [randomUUID(), u.name, u.email, hash, u.role, u.vehicle],
      );
    }
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function rideStatus(reference: string): Promise<{ status: string; driver: string | null }> {
  const { rows } = await db().query<{ status: string; driver: string | null }>(
    "SELECT r.status, u.email AS driver FROM rides r LEFT JOIN users u ON u.id = r.driver_id WHERE r.reference = $1",
    [reference],
  );
  if (!rows[0]) throw new Error(`no ride ${reference}`);
  return rows[0];
}

export async function closeDatabase(): Promise<void> {
  await pool?.end();
  pool = undefined;
}
