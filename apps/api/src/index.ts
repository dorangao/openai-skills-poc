import { createApp } from "./app.js";
import { loadRuntimeEnv } from "./env.js";

loadRuntimeEnv();

const port = Number(process.env.PORT ?? "3001");

createApp().listen(port, () => {
  console.log(`OpenAI Skills API listening on http://localhost:${port}`);
});
