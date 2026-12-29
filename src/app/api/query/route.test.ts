import { Patient } from "fhir/r4";
import { INSUFFICIENT_PATIENT_IDENTIFIERS } from "@/constants";
import { fullPatientQuery } from "@/app/backend/query-execution/service";
import {
  createNextRequest,
  suppressConsoleLogs,
} from "@/app/tests/integration/fixtures";
import { GET, POST } from "./route";

jest.mock("../api-auth", () => ({
  validateServiceToken: jest.fn().mockResolvedValue({ valid: true }),
}));
jest.mock("@/app/backend/db/service", () => ({
  __esModule: true,
  default: {},
}));
jest.mock("@/app/backend/fhir-servers/lib", () => ({
  getFhirServerNames: jest.fn().mockResolvedValue(["Test Server"]),
}));
jest.mock("@/app/backend/query-building/lib", () => ({
  getSavedQueryByIdHelp: jest.fn().mockResolvedValue({ queryName: "Syphilis" }),
}));
jest.mock("@/app/backend/query-execution/service", () => ({
  fullPatientQuery: jest.fn().mockResolvedValue({}),
}));

const mockFullPatientQuery = fullPatientQuery as jest.Mock;

const VALID_PHONE = "517-425-1398";
const OTHER_VALID_PHONE = "555-123-4567";

const queryParams = (extra: Record<string, string> = {}) =>
  new URLSearchParams({ id: "query-id", fhir_server: "Test Server", ...extra });

const getWith = (identifiers: Record<string, string>) =>
  GET(
    createNextRequest(
      undefined,
      queryParams({
        given: "Hyper",
        family: "Unlucky",
        dob: "1975-12-06",
        ...identifiers,
      }),
    ),
  );

const postFhirWith = (telecom: Patient["telecom"]) =>
  POST(
    createNextRequest(
      {
        resourceType: "Patient",
        name: [{ given: ["Hyper"], family: "Unlucky" }],
        birthDate: "1975-12-06",
        telecom,
      },
      queryParams(),
    ),
  );

const postHl7WithEmail = (email: string) =>
  POST(
    createNextRequest(
      [
        "MSH|^~\\&|SENDER|FAC|RECEIVER|FAC|20240715133627||ORU^R01|1|T|2.5.1",
        `PID|1||8692756||Unlucky^Hyper||19751206|M|||||^^^${email}`,
      ].join("\r"),
      queryParams({ message_format: "HL7" }),
    ),
  );

async function expectAccepted(
  response: Response,
  expected: Record<string, unknown>,
) {
  expect(response.status).toBe(200);
  expect(mockFullPatientQuery).toHaveBeenCalledWith(
    expect.objectContaining(expected),
  );
}

async function expectRejected(response: Response) {
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.issue[0].diagnostics).toBe(INSUFFICIENT_PATIENT_IDENTIFIERS);
  expect(mockFullPatientQuery).not.toHaveBeenCalled();
}

beforeEach(() => {
  suppressConsoleLogs();
  mockFullPatientQuery.mockClear();
});

describe("phone validation", () => {
  it("accepts a FHIR patient with two valid phones", async () => {
    const response = await postFhirWith([
      { system: "phone", value: VALID_PHONE },
      { system: "phone", value: OTHER_VALID_PHONE },
    ]);
    await expectAccepted(response, { phone: "5174251398;5551234567" });
  });

  it("rejects a FHIR patient with a mix of valid and invalid phones", async () => {
    await expectRejected(
      await postFhirWith([
        { system: "phone", value: VALID_PHONE },
        { system: "phone", value: "123" },
      ]),
    );
  });

  it("accepts a FHIR patient whose email has a home use", async () => {
    const response = await postFhirWith([
      { system: "phone", use: "home", value: VALID_PHONE },
      { system: "email", use: "home", value: "hyper@example.com" },
    ]);
    await expectAccepted(response, {
      phone: "5174251398",
      email: "hyper@example.com",
    });
  });

  it("accepts a GET with two valid phones", async () => {
    const phone = `${VALID_PHONE};${OTHER_VALID_PHONE}`;
    await expectAccepted(await getWith({ phone }), { phone });
  });

  it("rejects a GET with a mix of valid and invalid phones", async () => {
    await expectRejected(await getWith({ phone: `${VALID_PHONE};123` }));
  });
});

describe("email validation", () => {
  it.each(["a@example.com", "a@example.com;b@example.com"])(
    "accepts a GET with email '%s'",
    async (email) => {
      await expectAccepted(await getWith({ email }), { email });
    },
  );

  it.each([
    "not-an-email",
    " ",
    "a@example.com;not-an-email",
    "a@example.com;",
    ";",
  ])("rejects a GET with email '%s', even with an MRN", async (email) => {
    await expectRejected(await getWith({ email, mrn: "8692756" }));
  });

  it("treats an empty email as not provided", async () => {
    await expectRejected(await getWith({ email: "" }));
    await expectAccepted(await getWith({ email: "", mrn: "8692756" }), {
      mrn: "8692756",
    });
  });

  it("accepts a FHIR patient with two valid emails", async () => {
    const response = await postFhirWith([
      { system: "email", value: "a@example.com" },
      { system: "email", value: "b@example.com" },
    ]);
    await expectAccepted(response, { email: "a@example.com;b@example.com" });
  });

  it("rejects a FHIR patient whose only contact is a malformed email", async () => {
    await expectRejected(
      await postFhirWith([{ system: "email", value: "not-an-email" }]),
    );
  });

  it("validates the email in an HL7 message", async () => {
    await expectRejected(await postHl7WithEmail("not-an-email"));
    await expectAccepted(await postHl7WithEmail("hyper@example.com"), {
      email: "hyper@example.com",
    });
  });
});
