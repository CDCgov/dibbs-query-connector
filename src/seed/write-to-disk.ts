import { Bundle, Resource, ValueSet, Parameters } from "fhir/r4";
import { writeFile, access, constants, readFile } from "fs/promises";
import { createHash } from "crypto";
import { getVsacCapability } from "./api-calls";
import { VsacResult } from "./utils";
import { CodedConditionParameter } from "./service";

export type ApiManifestFile = {
  version: string;
  releaseDate: string;
  hash: string;
  resourceCount: number;
  fetchedAtUtc: string;
};

type ApiManifest = {
  manifestVersion: number;
  name: string;
  files: Record<string, ApiManifestFile>;
};

function generateErsdIdentificationProperties(data: Bundle) {
  const entryResources = data["entry"];

  const bundleErsdSpecificationCandiates = entryResources?.filter(
    (e) => e.fullUrl === ERSD_SPECIFICATION_LIBRARY_URL,
  );

  if (
    !bundleErsdSpecificationCandiates ||
    bundleErsdSpecificationCandiates.length != 1
  ) {
    throw Error(
      "Should have exactly one specification resource per eRSD bundle",
    );
  }

  const bundleSpecification = bundleErsdSpecificationCandiates[0].resource as
    ErsdSpecificationResource | undefined;

  const releaseVersion = bundleSpecification
    ? bundleSpecification["version"]
    : "";
  const releaseDate = bundleSpecification ? bundleSpecification["date"] : "";

  return {
    filename: `ersd_${releaseVersion}`,
    releaseVersion: releaseVersion,
    releaseDate: releaseDate,
  };
}

const ERSD_SPECIFICATION_LIBRARY_URL =
  "http://ersd.aimsplatform.org/fhir/Library/ersd-specification";

type ErsdSpecificationResource = Resource & {
  version: string;
  date: string;
  id: string;
};

function generateErsdManifestDetails(
  data: Bundle<Resource>,
  hash: string,
  manifestVersion: number,
) {
  const entryResources = data["entry"];
  const entryValueSets =
    entryResources?.filter(
      (e) =>
        (e.resource as { resourceType?: string })?.resourceType === "ValueSet",
    ) ?? [];

  const { filename, releaseDate, releaseVersion } =
    generateErsdIdentificationProperties(data);

  return {
    manifestDetails: {
      manifestVersion: manifestVersion,
      name: "ersd",
      files: {
        [filename]: {
          version: releaseVersion,
          releaseDate: releaseDate,
          hash: hash,
          fetchedAtUtc: new Date().toISOString(),
          resourceCount: entryValueSets.length,
        },
      },
    } as ApiManifest,
    ersdValueSets: entryValueSets,
  };
}
/**
 * Write the fetched eRSD resources to disk
 *
 * @param data Fetched eRSD bundle. Will use the bundle ID as the filename
 * @param outputDir Output directory to write the final artifacts to
 * @param manifestVersion Version of the manifest denoting the current schema that
 * the ingest parsing code supports
 * @returns None - compiled resource file will be written to disk
 */
export async function writeErsdData(
  data: Bundle<Resource>,
  outputDir: string,
  manifestVersion: number,
) {
  const { filename } = generateErsdIdentificationProperties(data);

  const filePath = `${outputDir}/${filename}.json`;

  const entryResources = data?.entry;
  if (entryResources === undefined) {
    throw Error("No entry resources found in file bundle");
  }

  console.log(
    `📝 Writing ${entryResources.length} fetched eRSD resources to disk`,
  );

  await writeFile(filePath, JSON.stringify(data?.entry), "utf-8");
  const fileHash = await calculateContentHash(filePath);
  const { manifestDetails, ersdValueSets } = generateErsdManifestDetails(
    data,
    fileHash,
    manifestVersion,
  );
  console.log("✅ File written successfully!");

  return { ersdManifest: manifestDetails, ersdValueSets };
}

export type VsacRelease = {
  releaseVersion: string;
  releaseDate: string;
  filename: string;
};

/**
 * Fetches the VSAC release metadata used to name and version the VSAC artifact.
 * Separate from writeVSACData so that every network call can finish before
 * anything is written to disk.
 * @returns The VSAC release version, date and base filename
 * @throws Error if the VSAC capability statement can't be fetched
 */
export async function fetchVsacRelease(): Promise<VsacRelease> {
  const vsacCapabilityMetadata = await getVsacCapability();
  if (!vsacCapabilityMetadata.success) {
    throw Error("VSAC capability fetch failed");
  }
  const capability = vsacCapabilityMetadata.data;
  const releaseVersion = capability["software"]["version"];
  const releaseDate = capability["software"]["releaseDate"];
  const filename = `${capability["software"]["name"]}_${releaseVersion}`;

  return { releaseVersion, releaseDate, filename };
}

async function generateVsacManifestDetails(
  data: ValueSet[],
  filename: string,
  releaseVersion: string,
  releaseDate: string,
  hash: string,
  manifestVersion: number,
) {
  return {
    manifestDetails: {
      manifestVersion: manifestVersion,
      name: "vsac",
      files: {
        [filename]: {
          version: releaseVersion,
          releaseDate: releaseDate,
          hash: hash,
          fetchedAtUtc: new Date().toISOString(),
          resourceCount: data.length,
        },
      },
    } as ApiManifest,
  };
}
/**
 * Write the fetched VSAC resources to disk
 *
 * @param valueSetData Fetched VSAC bundle. Will use the bundle ID as the filename
 * @param parameterData Condition Parameters resources fetched from VSAC. Will use the bundle ID as the filename
 * @param ersd Corresponding eRSD bundle. Will use the bundle ID in the resulting filename
 * @param vsacRelease VSAC release metadata from fetchVsacRelease
 * @param outputDir Output directory to write the final artifacts to
 * @param manifestVersion
 * @returns None - compiled resource file will be written to disk
 */
export async function writeVSACData(
  valueSetData: VsacResult[],
  parameterData: CodedConditionParameter[],
  ersd: Bundle,
  vsacRelease: VsacRelease,
  outputDir: string,
  manifestVersion: number,
) {
  const { releaseVersion, releaseDate, filename: vsacFilename } = vsacRelease;
  const { filename: ersdFilename } = generateErsdIdentificationProperties(ersd);

  const valueSets = valueSetData.map((r) => r.vs);

  const filename = `${vsacFilename}_${ersdFilename}`;
  const filePath = `${outputDir}/${filename}.json`;

  console.log(`📡  📝 Writing ${valueSets.length} resources to disk`);
  await writeFile(
    filePath,
    JSON.stringify({ valuesets: valueSets, conditions: parameterData }),
    "utf-8",
  );
  console.log("✅ File written successfully!");

  const fileHash = await calculateContentHash(filePath);
  const { manifestDetails } = await generateVsacManifestDetails(
    valueSets,
    filename,
    releaseVersion,
    releaseDate,
    fileHash,
    manifestVersion,
  );

  return manifestDetails;
}

/**
 * Function to validate seeded artifact manifest is compatible with seeded artifact code.
 *
 * @param mainfestPath
 * @param curManifestVersion
 * @returns True if no manifest exists or if the manifest is compatible. False otherwise.
 */
export async function checkForCompatibleManifest(
  mainfestPath: string,
  curManifestVersion: number,
) {
  try {
    await access(mainfestPath, constants.F_OK);
    const mainfestData = JSON.parse(await readFile(mainfestPath, "utf-8"));

    return {
      version: mainfestData["manifestVersion"],
      compatible: mainfestData["manifestVersion"] === curManifestVersion,
    };
  } catch {
    // otherwise, no artifacts are present, so we're good to go
    return {
      version: 0,
      compatible: true,
    };
  }
}

/**
 * Function to write API resource manifest to disk
 * @param mainfestPath - path to write file to
 * @param data - manifest data to write
 */
export async function createManifest(mainfestPath: string, data: ApiManifest) {
  await writeFile(mainfestPath, JSON.stringify(data, null, 2) + "\n", "utf-8");
}

/**
 * Hashes parsed JSON content for the manifest. Working from the parsed content
 * means that reformatting a file doesn't change its hash.
 * @param content Parsed JSON content
 * @returns string - sha256 hash string
 */
export function hashContent(content: unknown) {
  return createHash("sha256").update(JSON.stringify(content)).digest("hex");
}

/**
 * Hashes the parsed content of a JSON file for the manifest.
 * @param filePath Path of the JSON file to hash
 * @returns string - sha256 hash string to write to the manifest file.
 */
export async function calculateContentHash(filePath: string) {
  return hashContent(JSON.parse(await readFile(filePath, "utf-8")));
}
