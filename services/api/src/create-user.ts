import { Pool } from "pg";
import { hashPassword } from "./auth.ts";
import { newUser, postgresUrl } from "./validation.ts";

const database = postgresUrl.safeParse(process.env.DATABASE_URL);
const user = newUser.safeParse({
  username: process.env.BOLETA_USERNAME,
  password: process.env.BOLETA_PASSWORD,
  generation: process.env.STELLAR_GENERATION,
  role: process.env.BOLETA_ROLE,
  muxedId: process.env.BOLETA_MUXED_ID,
});
delete process.env.BOLETA_PASSWORD;

if (!database.success || !user.success) {
  console.error("Revisa los datos de la cuenta y DATABASE_URL");
  process.exitCode = 1;
} else {
  const pool = new Pool({ connectionString: database.data, connectionTimeoutMillis: 10_000 });
  const account = user.data;
  try {
    await pool.query(
      "INSERT INTO api_users (username, password_hash, role, generation, muxed_id) VALUES ($1, $2, $3, $4, $5)",
      [account.username, await hashPassword(account.password), account.role, account.generation,
        account.role === "operator" ? account.muxedId : null],
    );
    console.log("Cuenta creada");
  } catch {
    console.error("No se pudo crear la cuenta. Verifica que el usuario sea nuevo y exista la generación y el punto asignado.");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
