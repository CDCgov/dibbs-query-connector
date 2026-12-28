import { execFile } from "child_process";
import { readFile } from "fs/promises";
import { promisify } from "util";
import { BundleEntry, ValueSet } from "fhir/r4";
import { createErsdPayload } from "../process-data";
import { CodedConditionParameter } from "../service";
import { ErsdPayload } from "../utils";
import { ApiManifestFile, hashContent } from "../write-to-disk";

const execFileAsync = promisify(execFile);
const ARTIFACT_DIR = "src/app/artifacts";
// artifacts are tens of MB, well past execFile's 1 MB default
const GIT_MAX_BUFFER = 512 * 1024 * 1024;

// Returns the file's text, given a path relative to the repo root
type ReadText = (path: string) => Promise<string>;

type LoadedFile = {
  name: string;
  manifest: ApiManifestFile;
  contentHash: string;
};

export type ArtifactSet = {
  ersd: LoadedFile & { valueSets: ValueSet[] };
  vsac: LoadedFile & {
    valueSets: ValueSet[];
    // undefined for artifacts generated before conditions were stored
    conditions?: CodedConditionParameter[];
  };
  // what the app derives from the eRSD when seeding
  payload: ErsdPayload;
};

async function loadFile(source: "ersd" | "vsac", readText: ReadText) {
  const dir = `${ARTIFACT_DIR}/${source}`;
  const manifest = JSON.parse(await readText(`${dir}/manifest.json`));
  // same choice of file as read-db-artifacts.ts
  const name = Object.keys(manifest.files ?? {}).sort()[0];
  if (!name) {
    throw new Error(`No files listed in ${dir}/manifest.json`);
  }

  const content = JSON.parse(await readText(`${dir}/${name}.json`));
  return {
    file: {
      name,
      manifest: manifest.files[name] as ApiManifestFile,
      contentHash: hashContent(content),
    },
    content,
  };
}

async function loadArtifacts(readText: ReadText): Promise<ArtifactSet> {
  const ersd = await loadFile("ersd", readText);
  const vsac = await loadFile("vsac", readText);

  const ersdEntries = (ersd.content as BundleEntry[]).filter(
    (e) => e.resource?.resourceType === "ValueSet",
  );
  // the VSAC artifact used to be a bare array of value sets
  const { valuesets, conditions } = Array.isArray(vsac.content)
    ? { valuesets: vsac.content, conditions: undefined }
    : vsac.content;

  return {
    ersd: {
      ...ersd.file,
      valueSets: ersdEntries.map((e) => e.resource as ValueSet),
    },
    vsac: { ...vsac.file, valueSets: valuesets, conditions },
    payload: createErsdPayload(ersdEntries),
  };
}

/**
 * Loads the artifacts currently on disk.
 * @returns The working tree's artifacts
 */
export async function loadWorkingTreeArtifacts(): Promise<ArtifactSet> {
  return loadArtifacts((path) => readFile(path, "utf-8"));
}

async function git(...args: string[]) {
  const { stdout } = await execFileAsync("git", args, {
    maxBuffer: GIT_MAX_BUFFER,
  });
  return stdout;
}

/**
 * Loads the artifacts as they were where the current branch left the base ref.
 * Using the merge base keeps newer changes on the base branch out of the diff.
 * @param ref Git ref to compare against
 * @returns The commit used and its artifacts, which are undefined if that
 * commit has none
 * @throws Error if the ref can't be resolved
 */
export async function loadBaseArtifacts(
  ref: string,
): Promise<{ commit: string; artifacts?: ArtifactSet }> {
  let commit: string;
  try {
    commit = (await git("merge-base", "--end-of-options", ref, "HEAD")).trim();
  } catch (e) {
    throw new Error(
      `Can't find a common commit with "${ref}". Fetch it, or pass another ref with --base.`,
      { cause: e },
    );
  }

  const manifests = await git(
    "ls-tree",
    "--name-only",
    commit,
    `${ARTIFACT_DIR}/ersd/manifest.json`,
    `${ARTIFACT_DIR}/vsac/manifest.json`,
  );
  if (manifests.trim().split("\n").length < 2) {
    return { commit };
  }

  return {
    commit,
    artifacts: await loadArtifacts((path) => git("show", `${commit}:${path}`)),
  };
}
