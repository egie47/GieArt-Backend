import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { env } from "./env";

if (!env.DB_HOST || !env.DB_USER || !env.DB_PASSWORD || !env.DB_NAME) {
  throw new Error("Database configuration is incomplete");
}

const caCert = process.env.DB_CA_CERT;

const sslConfig = env.DB_SSL
  ? {
      ca: caCert
        ? caCert.replace(/\\n/g, "\n")
        : readFileSync(resolve(process.cwd(), env.DB_CA_PATH), "utf8"),
    }
  : undefined;

export const pool = mysql.createPool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  database: env.DB_NAME,

  ssl: sslConfig,

  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});
