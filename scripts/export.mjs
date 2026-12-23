import { writeFileSync } from "node:fs";
import "../dist/src/app.js";
import { spec } from "../dist/src/docs.js";
writeFileSync("openapi.json", JSON.stringify(spec, null, 2) + "\n");
const lines = [
  "# USEEFFECT API",
  "",
  "Base URL: `/api/v1`. JSON schemas and parameters are in [openapi.json](openapi.json).",
  "",
  "| Method | Path | Access | Purpose |",
  "|---|---|---|---|",
];
for (const [path, group] of Object.entries(spec.paths))
  for (const [method, op] of Object.entries(group))
    lines.push(
      "| " +
        method.toUpperCase() +
        " | `" +
        path +
        "` | " +
        op.description.split(" • ")[0] +
        " | " +
        op.summary +
        " |",
    );
writeFileSync("API.md", lines.join("\n") + "\n");
