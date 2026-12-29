import { FhirResource } from "fhir/r4";
import { DibbsConceptType } from "./app/models/entities/valuesets";

export const MISSING_API_KEY_LITERAL = "MISSING_API_KEY";
export const INVALID_API_KEY_LITERAL = "INVALID_API_KEY";
export const UNAUTHORIZED_LITERAL = "UNAUTHORIZED";

export const GENERIC_ERROR_HEADING = "Something went wrong. ";
export const GENERIC_ERROR_BODY =
  "Please try again or contact us if the error persists";

export const USE_CASE_DETAILS = {
  "newborn-screening": {
    queryName: "Newborn screening follow-up",
    condition: "Newborn Screening",
    // These are the ID's defined in the vs_dump.sql file
    id: "f4a3a11c-6d04-4e61-9b56-0c372a673ff5",
  },
  syphilis: {
    queryName: "Syphilis case investigation",
    condition: "Congenital syphilis (disorder)",
    id: "392eccef-bac2-4e52-a7f1-e25c7751ddae",
  },
  gonorrhea: {
    queryName: "Gonorrhea case investigation",
    condition: "Gonorrhea (disorder)",
    id: "5cb1b270-5f4f-47ca-ad42-bb32a56770da",
  },
  chlamydia: {
    queryName: "Chlamydia case investigation",
    condition: "Chlamydia trachomatis infection (disorder)",
    id: "df25cc45-1d63-4bb7-831f-a681cbc7989e",
  },
  cancer: {
    queryName: "Cancer case investigation",
    condition: "Cancer (Leukemia)",
    id: "3389540d-1cca-4253-aa75-c1684dc5430f",
  },
  mdro: {
    queryName: "MDRO case investigation",
    condition: "Healthcare-Associated Events",
    id: "b4c9d2e7-6a1f-4e83-9c25-7f0a3d8b1e46",
  },
} as const;

export type USE_CASES = keyof typeof USE_CASE_DETAILS;

export type AddressData = {
  street1: string;
  street2: string;
  city: string;
  state: string;
  zip: string;
};

// Raw patient search form field values, persisted across the search flow so the
// form can be repopulated when a user revises a search that returned no matches.
export type PatientSearchFormValues = {
  firstName: string;
  lastName: string;
  dob: string;
  mrn: string;
  phone: string;
  email: string;
  address: AddressData;
  gender: string;
  race: string;
  ethnicity: string;
};

// CDC Race & Ethnicity code system used by the US Core race/ethnicity
// extensions and search parameters.
export const CDC_RACE_ETHNICITY_SYSTEM = "urn:oid:2.16.840.1.113883.6.238";

/* Labels and FHIR administrative-gender codes for the sex dropdown on the
 * query page. Labeled "Sex" in the UI to match the results display convention
 * (see formatSex), but all administrative-gender codes are searchable. */
export const genderOptions = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
  { value: "unknown", label: "Unknown" },
];

/* Labels and OMB race category codes (CDC Race & Ethnicity code system) for
 * the race dropdown on the query page */
export const raceOptions = [
  { value: "1002-5", label: "American Indian or Alaska Native" },
  { value: "2028-9", label: "Asian" },
  { value: "2054-5", label: "Black or African American" },
  { value: "2076-8", label: "Native Hawaiian or Other Pacific Islander" },
  { value: "2106-3", label: "White" },
];

/* Labels and OMB ethnicity category codes (CDC Race & Ethnicity code system)
 * for the ethnicity dropdown on the query page */
export const ethnicityOptions = [
  { value: "2135-2", label: "Hispanic or Latino" },
  { value: "2186-5", label: "Not Hispanic or Latino" },
];

//Create type to specify the demographic data fields for a patient
export type DemoDataFields = {
  Id: string;
  FirstName: string;
  LastName: string;
  DOB: string;
  MRN: string;
  Phone: string;
  Address: AddressData;
  Email: string;
};

export const HYPER_UNLUCKY_DEFAULT_ID = "f288c654-6885-4f48-999c-48d776dc06af";
/*
 * Common "Hyper Unlucky" patient data used for all non-newborn screening use cases
 */
export const hyperUnluckyPatient: DemoDataFields = {
  Id: HYPER_UNLUCKY_DEFAULT_ID,
  FirstName: "Hyper",
  LastName: "Unlucky",
  DOB: "1975-12-06",
  MRN: "8692756",
  Phone: "517-425-1398",
  Address: {
    street1: "49 Meadow St",
    street2: "",
    city: "Lansing",
    state: "MI",
    zip: "48864",
  },
  Email: "hyper.unlucky@email.com",
};

/*Labels and values for the state options dropdown on the query page*/
export const stateOptions = [
  { value: "AL", label: "AL - Alabama" },
  { value: "AK", label: "AK - Alaska" },
  { value: "AS", label: "AS - American Samoa" },
  { value: "AZ", label: "AZ - Arizona" },
  { value: "AR", label: "AR - Arkansas" },
  { value: "CA", label: "CA - California" },
  { value: "CO", label: "CO - Colorado" },
  { value: "CT", label: "CT - Connecticut" },
  { value: "DE", label: "DE - Delaware" },
  { value: "DC", label: "DC - District of Columbia" },
  { value: "FL", label: "FL - Florida" },
  { value: "GA", label: "GA - Georgia" },
  { value: "GU", label: "GU - Guam" },
  { value: "HI", label: "HI - Hawaii" },
  { value: "ID", label: "ID - Idaho" },
  { value: "IL", label: "IL - Illinois" },
  { value: "IN", label: "IN - Indiana" },
  { value: "IA", label: "IA - Iowa" },
  { value: "KS", label: "KS - Kansas" },
  { value: "KY", label: "KY - Kentucky" },
  { value: "LA", label: "LA - Louisiana" },
  { value: "ME", label: "ME - Maine" },
  { value: "MD", label: "MD - Maryland" },
  { value: "MA", label: "MA - Massachusetts" },
  { value: "MI", label: "MI - Michigan" },
  { value: "MN", label: "MN - Minnesota" },
  { value: "MS", label: "MS - Mississippi" },
  { value: "MO", label: "MO - Missouri" },
  { value: "MT", label: "MT - Montana" },
  { value: "NE", label: "NE - Nebraska" },
  { value: "NV", label: "NV - Nevada" },
  { value: "NH", label: "NH - New Hampshire" },
  { value: "NJ", label: "NJ - New Jersey" },
  { value: "NM", label: "NM - New Mexico" },
  { value: "NY", label: "NY - New York" },
  { value: "NC", label: "NC - North Carolina" },
  { value: "ND", label: "ND - North Dakota" },
  { value: "MP", label: "MP - Northern Mariana Islands" },
  { value: "OH", label: "OH - Ohio" },
  { value: "OK", label: "OK - Oklahoma" },
  { value: "OR", label: "OR - Oregon" },
  { value: "PA", label: "PA - Pennsylvania" },
  { value: "PR", label: "PR - Puerto Rico" },
  { value: "RI", label: "RI - Rhode Island" },
  { value: "SC", label: "SC - South Carolina" },
  { value: "SD", label: "SD - South Dakota" },
  { value: "TN", label: "TN - Tennessee" },
  { value: "TX", label: "TX - Texas" },
  { value: "UM", label: "UM - United States Minor Outlying Islands" },
  { value: "UT", label: "UT - Utah" },
  { value: "VT", label: "VT - Vermont" },
  { value: "VI", label: "VI - Virgin Islands" },
  { value: "VA", label: "VA - Virginia" },
  { value: "WA", label: "WA - Washington" },
  { value: "WV", label: "WV - West Virginia" },
  { value: "WI", label: "WI - Wisconsin" },
  { value: "WY", label: "WY - Wyoming" },
  { value: "AA", label: "AA - Armed Forces Americas" },
  { value: "AE", label: "AE - Armed Forces Africa" },
  { value: "AE", label: "AE - Armed Forces Canada" },
  { value: "AE", label: "AE - Armed Forces Europe" },
  { value: "AE", label: "AE - Armed Forces Middle East" },
  { value: "AP", label: "AP - Armed Forces Pacific" },
];

/* Mode that query pages can be in; determines what is displayed to the user */
export type QueryStep =
  "search" | "results" | "select-query" | "patient-results";

/* Mode that query building pages can be in; determines what is displayed to the user */
export type BuildStep = "selection" | "condition" | "valueset";

/* Mode that all pages can be in; used to set page data in context */
export type PageType =
  | "/"
  | "queryBuilding"
  | "fhir-servers"
  | "userManagement"
  | BuildStep
  | QueryStep;

export const metadata = {
  title: "Query Connector",
  description: "Try out TEFCA with queries for public health use cases.",
};

export const DEFAULT_ERSD_VERSION = "3";

export type ErsdConceptType =
  "iztc" | "ostc" | "lotc" | "lrtc" | "mrtc" | "dxtc" | "sdtc";

// Key order matters: when a value set is referenced by more than one umbrella,
// the later key wins. `iztc` (immunizations, added in eRSD 3.2.0) overlaps
// heavily with `mrtc`, so it goes first to keep those value sets typed as
// `mrtc` and only pick up the CVX vaccine sets that no other umbrella covers.
export const ersdToDibbsConceptMap: {
  [k in ErsdConceptType]: DibbsConceptType;
} = {
  iztc: "medications",
  ostc: "labs",
  lotc: "labs",
  lrtc: "labs",
  mrtc: "medications",
  dxtc: "conditions",
  sdtc: "conditions",
};

/**
 * A type guard function that checks if the given resource is a valid FHIR resource.
 * This ensures the resource has a `resourceType` field and is one of the allowed
 * resource types (Patient, Observation, DiagnosticReport, Condition, etc.).
 * @param resource - The resource to check.
 * @returns True if the resource is a valid FHIR resource, false otherwise.
 */
// Define a type guard to check if the object is a FHIR resource
export function isFhirResource(resource: unknown): resource is FhirResource {
  return (
    resource !== null &&
    typeof resource === "object" &&
    resource !== undefined &&
    "resourceType" in resource
  );
}

export const INVALID_QUERY = `Query identified in the id param not found in the set of saved queries. Please provide an ID that exists in the saved set of queries.`;
export const INVALID_FHIR_SERVERS = `Invalid fhir_server. Please provide a valid fhir_server.`;
export const RESPONSE_BODY_IS_NOT_PATIENT_RESOURCE =
  "Request body is not a Patient resource.";
export const MISSING_API_QUERY_PARAM = "Missing id or fhir_server.";
export const INVALID_MESSAGE_FORMAT =
  "Invalid message format. Format parameter needs to be either 'HL7' or 'FHIR'";
export const HL7_BODY_MISFORMAT =
  "Invalid HL7 request. Please add your HL7 message to the request body in between curly braces like so - { YOUR MESSAGE HERE } ";
export const MISSING_PATIENT_IDENTIFIERS =
  "No patient identifiers to parse from requestBody.";
export const INSUFFICIENT_PATIENT_IDENTIFIERS =
  "Invalid request. First name, last name, and date of birth are required, along with at least one of phone number, email, complete address, or MRN.";

// Constants for the code library
export const CUSTOM_CONDITION_ID = "custom_condition"; // This should be a unique identifier for the condition, we could just call it '0', but we will need some way to exclude it from certain screens, so that's why I lean toward it being hardcoded.
export const CUSTOM_CONDITION_NAME = "Additional codes from library"; // This is the name of the condition that will be displayed on the query repository home page
export const CUSTOM_VALUESET_ARRAY_ID = "custom"; // This array of valuesets that are user-managed (both user-created and non-user-created), we will need to add this to the query_data table in the query table
