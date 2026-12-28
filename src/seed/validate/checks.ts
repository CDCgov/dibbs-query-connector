import {
  isUmbrellaErsdId,
  isVsacOid,
  stripErsdVersionSuffix,
} from "../process-data";
import {
  getComposeCodes,
  getConditionVersion,
  getExpandedCodes,
} from "./codes";
import { ArtifactSet } from "./load";

export type CheckResult = {
  title: string;
  // one line of evidence, shown whether or not the check passed
  detail: string;
  // the check passed if this is empty
  failures: string[];
};

// eRSD value sets we knowingly leave out of the seed because VSAC can't resolve
// them. Ids are listed without their release suffix (eltc-3.2.0 -> eltc). Before
// adding one, confirm that its codes don't need to be seeded some other way.
const KNOWN_SKIPPED_ERSD_IDS = [
  // groupings whose members are all covered by a mapped grouping
  "artc",
  "eltc",
  // APHL-authored provisional value sets
  "ebolavirus-provisional-codes-PROVISIONAL",
  "hantavirus-provisional-codes-PROVISIONAL",
];

function checkManifest({ ersd, vsac }: ArtifactSet): CheckResult {
  const failures = [ersd, vsac].flatMap((file) => {
    const problems: string[] = [];
    if (file.contentHash !== file.manifest.hash) {
      problems.push(`${file.name}: content hash doesn't match`);
    }
    if (file.valueSets.length !== file.manifest.resourceCount) {
      problems.push(
        `${file.name}: manifest says ${file.manifest.resourceCount} value sets, file has ${file.valueSets.length}`,
      );
    }
    return problems;
  });
  return {
    title: "Files match their manifests",
    detail: `${ersd.name}, ${vsac.name}`,
    failures,
  };
}

function checkSameErsdRelease({ ersd, vsac }: ArtifactSet): CheckResult {
  return {
    title: "VSAC artifact was built from the committed eRSD release",
    detail: `eRSD ${ersd.manifest.version}`,
    // the eRSD filename is the only record of this in the VSAC artifact
    failures: vsac.name.endsWith(`_${ersd.name}`)
      ? []
      : [`${vsac.name} wasn't built from ${ersd.name}`],
  };
}

function checkNothingMissing({ vsac, payload }: ArtifactSet): CheckResult {
  const oids = new Set(payload.oids);
  const conditions = new Map(payload.conditions.map((c) => [c.code, c.text]));
  const vsacOids = new Set(vsac.valueSets.map((vs) => vs.id));
  const vsacConditions = new Set(vsac.conditions?.map((c) => c.snomedCode));

  return {
    title: "Every eRSD value set and condition is in the VSAC artifact",
    detail: `${oids.size} value sets, ${conditions.size} conditions`,
    failures: [
      ...[...oids]
        .filter((oid) => !vsacOids.has(oid))
        .map((oid) => `value set ${oid}`),
      ...[...conditions]
        .filter(([code]) => !vsacConditions.has(code))
        .map(([code, text]) => `condition ${code} (${text})`),
    ],
  };
}

function checkCodesAgree({ ersd, vsac }: ArtifactSet): CheckResult {
  const vsacByOid = new Map(vsac.valueSets.map((vs) => [vs.id, vs]));
  const failures: string[] = [];
  let compared = 0;

  for (const ersdVs of ersd.valueSets) {
    if (!isVsacOid(ersdVs.id)) continue;
    const vsacVs = vsacByOid.get(stripErsdVersionSuffix(ersdVs.id ?? ""));
    // reported by checkNothingMissing
    if (!vsacVs) continue;

    compared++;
    const ersdCodes = getExpandedCodes(ersdVs);
    const vsacCodes = getComposeCodes(vsacVs);
    const ersdOnly = [...ersdCodes].filter((c) => !vsacCodes.has(c)).length;
    const vsacOnly = [...vsacCodes.keys()].filter(
      (c) => !ersdCodes.has(c),
    ).length;
    if (ersdOnly || vsacOnly) {
      failures.push(
        `${vsacVs.title} (${vsacVs.id}): ${ersdOnly} codes only in eRSD version ${ersdVs.version}, ${vsacOnly} only in VSAC version ${vsacVs.version}`,
      );
    }
  }

  return {
    title: "eRSD and VSAC list the same codes",
    detail: `${compared} value sets compared`,
    failures,
  };
}

function checkSingleInclude({ vsac }: ArtifactSet): CheckResult {
  return {
    title: "No value set has codes that seeding would drop",
    detail: "Seeding reads only the first compose.include of each value set",
    failures: vsac.valueSets
      .filter((vs) => (vs.compose?.include.length ?? 0) > 1)
      .map(
        (vs) =>
          `${vs.title} (${vs.id}) has ${vs.compose?.include.length} includes`,
      ),
  };
}

function checkServiceTypes({ payload }: ArtifactSet): CheckResult {
  return {
    title: "Every value set maps to a DIBBs concept type",
    detail: "Labs, medications or conditions, from the eRSD groupings",
    failures: payload.oids
      .filter((oid) => !payload.oidToErsdResourceMap.has(oid))
      .map((oid) => `value set ${oid}`),
  };
}

function checkConditionVersions({ vsac }: ArtifactSet): CheckResult {
  const conditions = vsac.conditions ?? [];
  return {
    title: "Every condition has a version",
    detail: "An empty version means the VSAC lookup failed during generation",
    failures: [
      ...new Set(
        conditions
          .filter((c) => !getConditionVersion(c))
          .map((c) => `condition ${c.snomedCode}`),
      ),
    ],
  };
}

function checkSkippedErsdValueSets({ ersd }: ArtifactSet): CheckResult {
  const skipped = ersd.valueSets.filter(
    (vs) => !isUmbrellaErsdId(vs.id) && !isVsacOid(vs.id),
  );
  const describe = (id: string | undefined, codes: number) =>
    codes > 0 ? `${id} (${codes} codes)` : `${id}`;

  return {
    title: "Only known eRSD value sets are left out of the seed",
    detail: `Skipped: ${
      skipped
        .map((vs) => describe(vs.id, getExpandedCodes(vs).size))
        .join(", ") || "none"
    }`,
    failures: skipped
      .filter(
        (vs) =>
          !KNOWN_SKIPPED_ERSD_IDS.includes(
            (vs.id ?? "").replace(/-\d+(\.\d+)+$/, ""),
          ),
      )
      .map(
        (vs) =>
          `${vs.id} (${vs.title}) is new. Add it to KNOWN_SKIPPED_ERSD_IDS if leaving it out is intended`,
      ),
  };
}

/**
 * Runs every integrity check against a set of artifacts.
 * @param artifacts Artifacts to check
 * @returns One result per check
 */
export function runChecks(artifacts: ArtifactSet): CheckResult[] {
  return [
    checkManifest,
    checkSameErsdRelease,
    checkNothingMissing,
    checkCodesAgree,
    checkSingleInclude,
    checkServiceTypes,
    checkConditionVersions,
    checkSkippedErsdValueSets,
  ].map((check) => check(artifacts));
}
