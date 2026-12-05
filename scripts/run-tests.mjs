import { spawnSync } from "node:child_process";

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  console.error("Run this script through npm.");
  process.exit(1);
}

let failed = false;
for (const suite of ["test:scripts", "test:unit"]) {
  const result = spawnSync(process.execPath, [npmCli, "run", suite], {
    stdio: "inherit",
  });
  if (result.error) {
    console.error(`Could not run ${suite}: ${result.error.message}`);
    failed = true;
  } else if (result.status !== 0) {
    failed = true;
  }
}

if (failed) process.exitCode = 1;
