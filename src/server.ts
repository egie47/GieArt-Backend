import app from "./app";
import { env } from "./config/env";
import { pool } from "./config/database";

const startServer = async () => {
  try {
    // Test database connection
    const connection = await pool.getConnection();
    console.log("Database connected successfully");
    connection.release();

    // Start server and allow local network connections
    app.listen(env.PORT, "0.0.0.0", () => {
      console.log(`GIEART API running at http://0.0.0.0:${env.PORT}`);
    });
  } catch (error) {
    console.error("Database connection failed:", error);
    process.exit(1);
  }
};

startServer();
