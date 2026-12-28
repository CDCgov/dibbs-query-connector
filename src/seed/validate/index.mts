import { appendFile } from "fs/promises";
import { parseArgs } from "util";
import { runChecks } from "./checks";
import { diffArtifacts } from "./diff";
import { loadBaseArtifacts, loadWorkingTreeArtifacts } from "./load";
import { renderChecks, renderDiff } from "./report";

// Checks the generated API artifacts and reports what changed in them. Works
// offline: it only reads files on disk and in git. Failed checks exit non-zero,
// content changes are only reported.
//
//   npm run validate-api-artifacts -- [--base <git ref>] [--full]

async function publish(markdown: string) {
  console.log(`\n${markdown}`);
  // set by GitHub Actions, shown on the workflow run page
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n\n`);
  }
}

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
  await publish(renderChecks(results, options));
  if (results.some((r) => r.failures.length > 0)) {
    process.exitCode = 1;
  }

  const base = await loadBaseArtifacts(values.base);
  const baseLabel = `${values.base} (${base.commit.slice(0, 8)})`;
  await publish(
    base.artifacts
      ? renderDiff(diffArtifacts(base.artifacts, current), baseLabel, options)
      : `No artifacts at ${baseLabel} to compare against.`,
  );
} catch (error) {
  console.error("❌ Error validating API artifacts:", error);
  process.exitCode = 1;
}
