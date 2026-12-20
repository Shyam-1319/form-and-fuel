import { readFileSync } from "node:fs";
const config = JSON.parse(readFileSync("wrangler.json", "utf8"));
const base = process.env.APP_URL || config.vars.APP_URL;
for (const path of ["/", "/demo", "/workouts", "/demo/workouts", "/health", "/demo/health", "/fueling", "/demo/fueling", "/overview", "/demo/overview", "/api/health"]) {
  const response = await fetch(base + path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  if (path === "/fueling" && !response.headers.get("permissions-policy")?.includes("microphone=(self)"))
    throw new Error("Fueling voice input permission policy is missing");
  if (path === "/api/health") {
    const result = await response.json();
    if (result.status !== "ok" || result.database !== true)
      throw new Error("Database health check failed");
    if (config.vars.AI_ENABLED === "true" && result.ai !== true)
      throw new Error("Production AI configuration check failed");
    if (config.vars.AI_VISION_ENABLED === "true" && result.photo !== true)
      throw new Error("Production photo configuration check failed");
  } else if (!(await response.text()).includes('id="root"'))
    throw new Error(`${path}: app shell missing`);
  console.log(`${path}: passed`);
}
const privateResponse = await fetch(base + "/api/records");
for (const path of ["/api/overview?today=2026-12-14","/api/overview/route"]) {
  if ((await fetch(base + path)).status !== 401) throw new Error("Overview must reject anonymous access");
  console.log(path+" anonymous access rejected");
}
const weekResponse = await fetch(base + "/api/fueling/week?monday=2026-12-14");
if (weekResponse.status !== 401) throw new Error("Weekly plans must reject anonymous access");
console.log("Anonymous weekly plan access rejected");
if (privateResponse.status !== 401)
  throw new Error(`Private records must reject anonymous access with HTTP 401, got ${privateResponse.status}`);
console.log(`Private records without session: HTTP ${privateResponse.status}`);
const sessionResponse = await fetch(base + "/api/auth/get-session");
if (sessionResponse.status !== 200 || (await sessionResponse.json()) !== null)
  throw new Error("Anonymous session check failed");
console.log("Authentication configured; anonymous session is null: passed");
const authOptionsResponse = await fetch(base + "/api/auth-options");
if (!authOptionsResponse.ok) throw new Error("Authentication options check failed");
const authOptions = await authOptionsResponse.json();
if(typeof authOptions.google !== "boolean" || typeof authOptions.emailSignup !== "boolean")
  throw new Error("Unexpected authentication options");
console.log(`Google sign-in configured: ${authOptions.google ? "yes" : "no"}`);
