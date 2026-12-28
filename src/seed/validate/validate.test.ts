import { BundleEntry, ValueSet } from "fhir/r4";
import { suppressConsoleLogs } from "@/app/tests/integration/fixtures";
import { createErsdPayload } from "../process-data";
import { CodedConditionParameter } from "../service";
import { runChecks } from "./checks";
import { diffArtifacts } from "./diff";
import { ArtifactSet } from "./load";
import { renderDiff } from "./report";

const SYSTEM = "http://loinc.org";
const FLU = "1.2.3";
const MEASLES = "1.2.4";

type Options = {
  codes?: string[];
  vsacVersion?: string;
  vsacOverrides?: Partial<ValueSet>;
  conditionVersion?: string;
  extraErsd?: ValueSet[];
};

const include = (codes: string[]) => ({
  system: SYSTEM,
  concept: codes.map((code) => ({ code, display: `Display ${code}` })),
});

function ersdValueSet(oid: string, codes: string[], condition: string) {
  return {
    resourceType: "ValueSet",
    id: `${oid}-20240619`,
    status: "active",
    useContext: [
      {
        code: { code: "focus" },
        valueCodeableConcept: {
          coding: [{ system: "http://snomed.info/sct", code: `c-${oid}` }],
          text: condition,
        },
      },
    ],
    expansion: {
      timestamp: "2024-06-19",
      contains: codes.map((code) => ({ system: SYSTEM, code })),
    },
  } as ValueSet;
}

// Two value sets, for influenza and measles. Options apply to influenza.
function buildArtifacts({
  codes = ["a", "b"],
  vsacVersion = "1",
  vsacOverrides = {},
  conditionVersion = "2026",
  extraErsd = [],
}: Options = {}): ArtifactSet {
  const ersdValueSets = [
    {
      resourceType: "ValueSet",
      id: "lotc-3.2.0",
      status: "active",
      compose: {
        include: [FLU, MEASLES].map((oid) => ({
          valueSet: [`http://cts.nlm.nih.gov/fhir/ValueSet/${oid}|1`],
        })),
      },
    } as ValueSet,
    ersdValueSet(FLU, codes, "Influenza"),
    ersdValueSet(MEASLES, ["m"], "Measles"),
    ...extraErsd,
  ];
  const vsacValueSets = [
    {
      resourceType: "ValueSet",
      id: FLU,
      title: "Flu labs",
      status: "active",
      version: vsacVersion,
      compose: { include: [include(codes)] },
      ...vsacOverrides,
    },
    {
      resourceType: "ValueSet",
      id: MEASLES,
      title: "Measles labs",
      status: "active",
      version: "1",
      compose: { include: [include(["m"])] },
    },
  ] as ValueSet[];
  const file = (name: string, count: number) => ({
    name,
    contentHash: "hash",
    manifest: {
      version: "3.2.0",
      releaseDate: "",
      hash: "hash",
      resourceCount: count,
      fetchedAtUtc: "",
    },
  });

  return {
    ersd: {
      ...file("ersd_3.2.0", ersdValueSets.length),
      valueSets: ersdValueSets,
    },
    vsac: {
      ...file("vsac_2.26_ersd_3.2.0", vsacValueSets.length),
      valueSets: vsacValueSets,
      conditions: [FLU, MEASLES].map(
        (oid) =>
          ({
            resourceType: "Parameters",
            snomedCode: `c-${oid}`,
            parameter: [
              {
                name: "version",
                valueString: oid === FLU ? conditionVersion : "2026",
              },
            ],
          }) as CodedConditionParameter,
      ),
    },
    payload: createErsdPayload(
      ersdValueSets.map((resource): BundleEntry => ({ resource })),
    ),
  };
}

const failedChecks = (artifacts: ArtifactSet) =>
  runChecks(artifacts)
    .filter((r) => r.failures.length > 0)
    .map((r) => r.title);

beforeEach(() => {
  suppressConsoleLogs();
});

describe("runChecks", () => {
  it("passes consistent artifacts", () => {
    expect(failedChecks(buildArtifacts())).toEqual([]);
  });

  it("catches a file that doesn't match its manifest", () => {
    const artifacts = buildArtifacts();
    artifacts.vsac.contentHash = "edited";
    artifacts.ersd.manifest.resourceCount = 99;

    const [manifestCheck] = runChecks(artifacts);
    expect(manifestCheck.failures).toHaveLength(2);
  });

  it("catches artifacts from different eRSD releases", () => {
    const artifacts = buildArtifacts();
    artifacts.ersd.name = "ersd_3.3.0";
    expect(failedChecks(artifacts)).toEqual([
      "VSAC artifact was built from the committed eRSD release",
    ]);
  });

  it("catches missing value sets and conditions", () => {
    const artifacts = buildArtifacts();
    artifacts.vsac.valueSets.pop();
    artifacts.vsac.manifest.resourceCount--;
    artifacts.vsac.conditions?.pop();

    const failures = runChecks(artifacts).flatMap((r) => r.failures);
    expect(failures).toEqual([
      `value set ${MEASLES}`,
      `condition c-${MEASLES} (Measles)`,
    ]);
  });

  it("catches codes that differ between eRSD and VSAC", () => {
    const artifacts = buildArtifacts({
      vsacOverrides: { compose: { include: [include(["a", "x", "y"])] } },
    });
    const failures = runChecks(artifacts).flatMap((r) => r.failures);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("1 codes only in eRSD");
    expect(failures[0]).toContain("2 only in VSAC");
  });

  it("catches codes that seeding would drop", () => {
    const artifacts = buildArtifacts({
      vsacOverrides: { compose: { include: [include(["a"]), include(["b"])] } },
    });
    expect(failedChecks(artifacts)).toEqual([
      "No value set has codes that seeding would drop",
    ]);
  });

  it("catches value sets without a concept type", () => {
    const artifacts = buildArtifacts();
    artifacts.payload.oidToErsdResourceMap.delete(FLU);
    expect(failedChecks(artifacts)).toEqual([
      "Every value set maps to a DIBBs concept type",
    ]);
  });

  it("catches failed condition lookups", () => {
    expect(failedChecks(buildArtifacts({ conditionVersion: "" }))).toEqual([
      "Every condition has a version",
    ]);
  });

  it("allows only known skipped value sets", () => {
    const skipped = (id: string) =>
      ({ resourceType: "ValueSet", id, status: "active" }) as ValueSet;

    expect(
      failedChecks(buildArtifacts({ extraErsd: [skipped("eltc-3.3.0")] })),
    ).toEqual([]);
    expect(
      failedChecks(
        buildArtifacts({ extraErsd: [skipped("mpox-PROVISIONAL")] }),
      ),
    ).toEqual(["Only known eRSD value sets are left out of the seed"]);
  });
});

describe("diffArtifacts", () => {
  it("reports nothing for identical artifacts", () => {
    const report = renderDiff(
      diffArtifacts(buildArtifacts(), buildArtifacts()),
      "main",
    );
    expect(report).toContain(
      "No changes to value sets, codes or condition links.",
    );
  });

  it("groups code changes by condition and flags a missing version bump", () => {
    const diff = diffArtifacts(
      buildArtifacts(),
      buildArtifacts({ codes: ["b", "c"] }),
    );
    expect(diff.codeChanges).toHaveLength(1);
    expect(diff.codeChanges[0]).toMatchObject({
      oid: FLU,
      added: [`${SYSTEM}|c`],
      dropped: [`${SYSTEM}|a`],
      renamed: [],
    });

    const report = renderDiff(diff, "main");
    expect(report).toContain("### Code changes: Influenza (1)");
    expect(report).toContain("changed without a version bump");
  });

  it("separates version-only and untracked changes from code changes", () => {
    const versionOnly = diffArtifacts(
      buildArtifacts(),
      buildArtifacts({ vsacVersion: "2" }),
    );
    expect(versionOnly.codeChanges).toEqual([]);
    expect(versionOnly.versionOnlyChanges).toHaveLength(1);

    const dateOnly = diffArtifacts(
      buildArtifacts(),
      buildArtifacts({ vsacOverrides: { date: "2026-12-01" } }),
    );
    expect(dateOnly.versionOnlyChanges).toEqual([]);
    expect(dateOnly.otherChanges).toEqual({ count: 1, fields: ["date"] });
  });

  it("reports added, removed and retired value sets and their links", () => {
    const withoutMeasles = buildArtifacts();
    withoutMeasles.vsac.valueSets.pop();
    withoutMeasles.payload.conditions.pop();
    const full = buildArtifacts({ vsacOverrides: { status: "retired" } });

    const added = diffArtifacts(withoutMeasles, full);
    expect(added.addedValueSets.map((vs) => vs.oid)).toEqual([MEASLES]);
    expect(added.addedLinks).toHaveLength(1);
    expect(added.statusChanges).toMatchObject([
      { oid: FLU, oldStatus: "active", status: "retired" },
    ]);

    const removed = diffArtifacts(full, withoutMeasles);
    expect(removed.removedValueSets).toMatchObject([
      { oid: MEASLES, conditions: ["Measles"] },
    ]);
    expect(removed.removedLinks).toHaveLength(1);
  });

  it("compares condition versions only when the base has them", () => {
    const base = buildArtifacts({ conditionVersion: "2025" });
    expect(
      diffArtifacts(base, buildArtifacts()).conditionVersionChanges,
    ).toEqual([`Influenza (c-${FLU}): 2025 → 2026`]);

    base.vsac.conditions = undefined;
    expect(
      diffArtifacts(base, buildArtifacts()).conditionVersionChanges,
    ).toBeUndefined();
  });
});
