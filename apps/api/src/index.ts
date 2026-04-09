import { app } from "./app.js";
import { env } from "./config/env.js";

app.listen(Number(env.PORT), () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});
