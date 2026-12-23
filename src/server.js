import app from "./app.js";
import http from "http";
import { env } from "#config/env.js";
import { startTaskCron } from "#modules/task/task.cron.js";

const server = http.createServer(app); // ✅

startTaskCron();

server.listen(env.port, "0.0.0.0", () => {
  console.log(`${env.appName} listening on port ${env.port}`);
});
