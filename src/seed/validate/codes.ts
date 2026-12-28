import { ValueSet } from "fhir/r4";
import { CodedConditionParameter } from "../service";

/**
 * Lists the codes in a value set's compose block.
 * @param vs Value set to read
 * @returns Map of `system|code` to display name
 */
export function getComposeCodes(vs: ValueSet): Map<string, string> {
  return new Map(
    (vs.compose?.include ?? []).flatMap((inc) =>
      (inc.concept ?? []).map((c): [string, string] => [
        `${inc.system}|${c.code}`,
        c.display ?? "",
      ]),
    ),
  );
}

/**
 * Lists the codes in a value set's expansion, or its compose block if it has
 * no expansion.
 * @param vs Value set to read
 * @returns Set of `system|code` strings
 */
export function getExpandedCodes(vs: ValueSet): Set<string> {
  if (!vs.expansion?.contains) return new Set(getComposeCodes(vs).keys());
  return new Set(vs.expansion.contains.map((c) => `${c.system}|${c.code}`));
}

/**
 * Reads the code system version VSAC returned for a condition.
 * @param condition Condition lookup stored in the VSAC artifact
 * @returns The version, or an empty string if there isn't one
 */
export function getConditionVersion(
  condition: CodedConditionParameter,
): string {
  const version = condition.parameter?.find((p) => p.name === "version");
  return version?.valueString ?? "";
}
