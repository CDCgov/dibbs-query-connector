import { parseArgs } from "util";
import { runChecks } from "./checks";
import { diffArtifacts } from "./diff";
import { loadBaseArtifacts, loadWorkingTreeArtifacts } from "./load";
import { renderChecks, renderDiff } from "./report";

// Checks the generated API artifacts and reports what changed in them. Works
// offline: it only reads files on disk and in git. Failed checks exit non-zero,
// content changes are only reported. CI doesn't run this, so run it by hand after
// regenerating the artifacts.
//
//   npm run validate-api-artifacts -- [--base <git ref>] [--full]

try {
  const { values } = parseArgs({
    options: {
      base: { type: "string", default: "origin/main" },
      full: { type: "boolean", default: false },
    },
  });
  const options = { full: values.full };

  const current = await loadWorkingTreeArtifacts();
  const results = runChecks(current);
  console.log(`\n${renderChecks(results, options)}`);
  if (results.some((r) => r.failures.length > 0)) {
    process.exitCode = 1;
  }

  const base = await loadBaseArtifacts(values.base);
  const baseLabel = `${values.base} (${base.commit.slice(0, 8)})`;
  const changes = base.artifacts
    ? renderDiff(diffArtifacts(base.artifacts, current), baseLabel, options)
    : `No artifacts at ${baseLabel} to compare against.`;
  console.log(`\n${changes}`);
} catch (error) {
  console.error("❌ Error validating API artifacts:", error);
  process.exitCode = 1;
}
