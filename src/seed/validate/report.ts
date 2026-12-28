import { CheckResult } from "./checks";
import { ArtifactDiff, ValueSetChange } from "./diff";

const DEFAULT_MAX_ITEMS = 25;
const DEFAULT_MAX_CODES = 5;

type ReportOptions = {
  // list everything instead of capping long lists
  full?: boolean;
};

function capItems(items: string[], max: number, separator: string) {
  const shown = items.slice(0, max);
  const hidden = items.length - shown.length;
  return [...shown, ...(hidden > 0 ? [`... and ${hidden} more`] : [])].join(
    separator,
  );
}

function section(title: string, items: string[], { full }: ReportOptions) {
  if (items.length === 0) return [];
  const max = full ? Infinity : DEFAULT_MAX_ITEMS;
  return [
    `### ${title} (${items.length})`,
    capItems(
      items.map((i) => `- ${i}`),
      max,
      "\n",
    ),
  ];
}

function describeCodeChange(vs: ValueSetChange, { full }: ReportOptions) {
  const versions =
    vs.oldVersion === vs.version
      ? `**changed without a version bump**, still ${vs.version}`
      : `${vs.oldVersion} → ${vs.version}`;
  const max = full ? Infinity : DEFAULT_MAX_CODES;
  const codeLines = (
    [
      ["Added", vs.added],
      ["Dropped", vs.dropped],
      ["Renamed", vs.renamed],
    ] as const
  )
    .filter(([, codes]) => codes.length > 0)
    .map(
      ([label, codes]) =>
        `\n  - ${label} ${codes.length}: ${capItems([...codes], max, ", ")}`,
    );
  return `${vs.title} (${vs.oid}), ${versions}${codeLines.join("")}`;
}

function codeChangeSections(changes: ValueSetChange[], options: ReportOptions) {
  const byConditions = new Map<string, ValueSetChange[]>();
  for (const change of changes) {
    const key = change.conditions.join(", ") || "No linked condition";
    byConditions.set(key, [...(byConditions.get(key) ?? []), change]);
  }
  return [...byConditions]
    .sort(([a], [b]) => a.localeCompare(b))
    .flatMap(([conditions, group]) =>
      section(
        `Code changes: ${conditions}`,
        group.map((vs) => describeCodeChange(vs, options)),
        options,
      ),
    );
}

/**
 * Renders the check results as markdown.
 * @param results Results of every check
 * @param options Report options
 * @returns Markdown report
 */
export function renderChecks(
  results: CheckResult[],
  options: ReportOptions = {},
): string {
  const failed = results.filter((r) => r.failures.length > 0).length;
  const max = options.full ? Infinity : DEFAULT_MAX_ITEMS;
  return [
    "## Artifact checks",
    results
      .map(({ title, detail, failures }) => {
        const status = failures.length > 0 ? "❌" : "✅";
        const failureLines = failures.length
          ? "\n" +
            capItems(
              failures.map((f) => `  - ${f}`),
              max,
              "\n",
            )
          : "";
        return `- ${status} ${title}. ${detail}${failureLines}`;
      })
      .join("\n"),
    failed > 0
      ? `**${failed} of ${results.length} checks failed.**`
      : `All ${results.length} checks passed.`,
  ].join("\n\n");
}

/**
 * Renders the content changes as markdown.
 * @param diff Changes to render
 * @param baseLabel Name of what the artifacts were compared against
 * @param options Report options
 * @returns Markdown report
 */
export function renderDiff(
  diff: ArtifactDiff,
  baseLabel: string,
  options: ReportOptions = {},
): string {
  const describe = (vs: {
    title: string;
    oid: string;
    codeCount: number;
    conditions: string[];
  }) =>
    `${vs.title} (${vs.oid}), ${vs.codeCount} codes, for ${vs.conditions.join(", ") || "no linked condition"}`;

  const changes = [
    ...section("Value sets added", diff.addedValueSets.map(describe), options),
    ...section(
      "Value sets removed",
      diff.removedValueSets.map(describe),
      options,
    ),
    ...section(
      "Value set status changes",
      diff.statusChanges.map(
        (vs) => `${describe(vs)}: ${vs.oldStatus} → ${vs.status}`,
      ),
      options,
    ),
    ...codeChangeSections(diff.codeChanges, options),
    ...section(
      "New versions with the same codes",
      diff.versionOnlyChanges.map(
        (vs) => `${vs.title} (${vs.oid}), ${vs.oldVersion} → ${vs.version}`,
      ),
      options,
    ),
    ...section("Condition links added", diff.addedLinks, options),
    ...section("Condition links removed", diff.removedLinks, options),
    ...section(
      "Condition version changes",
      diff.conditionVersionChanges ?? [],
      options,
    ),
  ];

  const notes = [
    ...(diff.otherChanges.count > 0
      ? [
          `${diff.otherChanges.count} value sets changed only in other fields: ${diff.otherChanges.fields.join(", ")}.`,
        ]
      : []),
    ...(diff.conditionVersionChanges === undefined
      ? [
          "The base artifact has no condition data, so condition versions weren't compared.",
        ]
      : []),
  ];

  return [
    `## Content changes since ${baseLabel}`,
    diff.releases
      .map((r) =>
        r.old === r.new
          ? `- ${r.name}: ${r.new} (same release)`
          : `- ${r.name}: ${r.old} → ${r.new}`,
      )
      .join("\n"),
    ...(changes.length > 0
      ? changes
      : ["No changes to value sets, codes or condition links."]),
    ...notes,
  ].join("\n\n");
}
