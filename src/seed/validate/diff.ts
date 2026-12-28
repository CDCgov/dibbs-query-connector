import { ValueSet } from "fhir/r4";
import { getComposeCodes, getConditionVersion } from "./codes";
import { ArtifactSet } from "./load";

type ValueSetSummary = {
  oid: string;
  title: string;
  version: string;
  codeCount: number;
  conditions: string[];
};

export type ValueSetChange = ValueSetSummary & {
  oldVersion: string;
  added: string[];
  dropped: string[];
  // same code, new display name
  renamed: string[];
};

export type ArtifactDiff = {
  releases: { name: string; old: string; new: string }[];
  addedValueSets: ValueSetSummary[];
  removedValueSets: ValueSetSummary[];
  statusChanges: (ValueSetSummary & { oldStatus: string; status: string })[];
  codeChanges: ValueSetChange[];
  versionOnlyChanges: ValueSetChange[];
  // value sets where only fields we don't track changed, and which fields
  otherChanges: { count: number; fields: string[] };
  addedLinks: string[];
  removedLinks: string[];
  // undefined if the base artifact has no condition data to compare
  conditionVersionChanges?: string[];
};

function getConditionsByOid({ payload }: ArtifactSet) {
  const byOid = new Map<string, Set<string>>();
  for (const { valueset_id, code, text } of payload.conditions) {
    const conditions = byOid.get(valueset_id) ?? new Set();
    byOid.set(valueset_id, conditions.add(text || code));
  }
  return byOid;
}

function getLinks({ payload, vsac }: ArtifactSet) {
  const titles = new Map(vsac.valueSets.map((vs) => [vs.id, vs.title]));
  // keyed by code and OID so that a renamed condition isn't a new link
  return new Map(
    payload.conditions.map((c) => [
      `${c.code}|${c.valueset_id}`,
      `${c.text} (${c.code}): ${titles.get(c.valueset_id) ?? "unknown value set"} (${c.valueset_id})`,
    ]),
  );
}

function getChangedFields(a: ValueSet, b: ValueSet) {
  const fields = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...fields].filter(
    (f) =>
      JSON.stringify(a[f as keyof ValueSet]) !==
      JSON.stringify(b[f as keyof ValueSet]),
  );
}

function diffConditionVersions(base: ArtifactSet, current: ArtifactSet) {
  if (!base.vsac.conditions) return undefined;

  const names = new Map(
    current.payload.conditions.map((c) => [c.code, c.text]),
  );
  const toVersions = (artifacts: ArtifactSet) =>
    new Map(
      artifacts.vsac.conditions?.map((c) => [
        c.snomedCode,
        getConditionVersion(c),
      ]),
    );
  const oldVersions = toVersions(base);

  // added and removed conditions already show up as links
  return [...toVersions(current)]
    .filter(([code, v]) => oldVersions.has(code) && oldVersions.get(code) !== v)
    .map(
      ([code, v]) =>
        `${names.get(code) ?? "unknown condition"} (${code}): ${oldVersions.get(code) || "none"} → ${v || "none"}`,
    );
}

/**
 * Compares the content that gets seeded from two sets of artifacts.
 * @param base Artifacts to compare against
 * @param current Artifacts being validated
 * @returns What changed between the two
 */
export function diffArtifacts(
  base: ArtifactSet,
  current: ArtifactSet,
): ArtifactDiff {
  const oldByOid = new Map(base.vsac.valueSets.map((vs) => [vs.id, vs]));
  const newByOid = new Map(current.vsac.valueSets.map((vs) => [vs.id, vs]));
  const oldConditions = getConditionsByOid(base);
  const newConditions = getConditionsByOid(current);
  const oldLinks = getLinks(base);
  const newLinks = getLinks(current);

  const summarize = (
    vs: ValueSet,
    conditions: Map<string, Set<string>>,
  ): ValueSetSummary => ({
    oid: vs.id ?? "",
    title: vs.title ?? vs.name ?? "Untitled",
    version: vs.version ?? "",
    codeCount: getComposeCodes(vs).size,
    conditions: [...(conditions.get(vs.id ?? "") ?? [])].sort(),
  });

  const diff: ArtifactDiff = {
    releases: (["ersd", "vsac"] as const).map((source) => ({
      name: source === "ersd" ? "eRSD" : "VSAC",
      old: base[source].manifest.version,
      new: current[source].manifest.version,
    })),
    addedValueSets: current.vsac.valueSets
      .filter((vs) => !oldByOid.has(vs.id))
      .map((vs) => summarize(vs, newConditions)),
    removedValueSets: base.vsac.valueSets
      .filter((vs) => !newByOid.has(vs.id))
      .map((vs) => summarize(vs, oldConditions)),
    statusChanges: [],
    codeChanges: [],
    versionOnlyChanges: [],
    otherChanges: { count: 0, fields: [] },
    addedLinks: [...newLinks]
      .filter(([key]) => !oldLinks.has(key))
      .map(([, label]) => label),
    removedLinks: [...oldLinks]
      .filter(([key]) => !newLinks.has(key))
      .map(([, label]) => label),
    conditionVersionChanges: diffConditionVersions(base, current),
  };
  const otherFields = new Set<string>();

  for (const [oid, vs] of newByOid) {
    const old = oldByOid.get(oid);
    if (!old) continue;

    const summary = summarize(vs, newConditions);
    const oldCodes = getComposeCodes(old);
    const newCodes = getComposeCodes(vs);
    const change: ValueSetChange = {
      ...summary,
      oldVersion: old.version ?? "",
      added: [...newCodes.keys()].filter((c) => !oldCodes.has(c)),
      dropped: [...oldCodes.keys()].filter((c) => !newCodes.has(c)),
      renamed: [...newCodes.keys()].filter(
        (c) => oldCodes.has(c) && oldCodes.get(c) !== newCodes.get(c),
      ),
    };
    const statusChanged = old.status !== vs.status;
    const codesChanged =
      change.added.length + change.dropped.length + change.renamed.length > 0;

    if (statusChanged) {
      diff.statusChanges.push({
        ...summary,
        oldStatus: old.status,
        status: vs.status,
      });
    }
    if (codesChanged) {
      diff.codeChanges.push(change);
    } else if (change.oldVersion !== change.version) {
      diff.versionOnlyChanges.push(change);
    } else if (!statusChanged) {
      const fields = getChangedFields(old, vs);
      if (fields.length > 0) diff.otherChanges.count++;
      fields.forEach((f) => otherFields.add(f));
    }
  }

  diff.otherChanges.fields = [...otherFields].sort();
  return diff;
}
