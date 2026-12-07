import { drizzle } from "drizzle-orm/mysql2";
import { pool } from "../config/database";

export const db = drizzle(pool);

