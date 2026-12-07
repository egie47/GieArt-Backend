/// <reference types="node" />

import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const sslEnabled = process.env.DB_SSL === "true";

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dialect: "mysql",

  dbCredentials: {
    host: process.env.DB_HOST!,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER!,
    password: process.env.DB_PASSWORD!,
    database: process.env.DB_NAME!,

    ssl: sslEnabled
      ? {
          ca: readFileSync(
            resolve(process.cwd(), process.env.DB_CA_PATH || "certs/ca.pem"),
            "utf8",
          ),
        }
      : undefined,
  },
});
