import { MISSING_API_KEY_LITERAL, INVALID_API_KEY_LITERAL } from "@/constants";
import {
  fetchConditionsFromVsac,
  fetchConditionWithRetry,
  fetchValueSetsFromVsac,
} from "./service";
import { getVsacCondition, getVsacValueSet } from "./api-calls";
import { suppressConsoleLogs } from "@/app/tests/integration/fixtures";
import ExampleVsacValueSet from "../app/tests/assets/VSACValueSet.json";
import { ErsdCondition, VSAC_MAX_FETCH_RETRIES } from "./utils";

jest.mock("./api-calls", () => {
  const originalModule = jest.requireActual("./api-calls");

  return {
    __esModule: true,
    ...originalModule,
    getVsacValueSet: jest.fn(),
    getVsacCondition: jest.fn(),
  };
});

jest.mock("./utils", () => {
  const originalModule = jest.requireActual("./utils");

  return {
    __esModule: true,
    ...originalModule,
    VSAC_RETRY_BASE_DELAY_MS: 0,
  };
});

const mockGetVsacValueSet = getVsacValueSet as unknown as jest.Mock;
const mockGetVsacCondition = getVsacCondition as unknown as jest.Mock;

const EXAMPLE_VSAC_OID = "2.16.840.1.113762.1.4.1146.170";
const CONDITION: ErsdCondition = {
  code: "code1",
  system: "system 1",
  text: "Condition One",
  valueset_id: "1234567",
};
const PARAMS_RESPONSE = {
  data: {
    resourceType: "Parameters",
    parameter: [
      {
        name: "name",
        valueString: "SNOMEDCT",
      },
      {
        name: "Oid",
        valueString: "2.16.840.1.113883.6.96",
      },
      { name: "display", valueString: "Condition One" },
      { name: "version", valueString: "http://vsac/version/2024" },
    ],
  },
  success: true,
};

const EXPECTED_CONDITION_RESPONSE = {
  snomedCode: "code1",
  resourceType: "Parameters",
  parameter: [
    {
      name: "name",
      valueString: "SNOMEDCT",
    },
    {
      name: "Oid",
      valueString: "2.16.840.1.113883.6.96",
    },
    {
      name: "display",
      valueString: "Condition One",
    },
    { name: "version", valueString: "http://vsac/version/2024" },
  ],
};

const EMPTY_CODED_PARAM_RESPONSE = {
  snomedCode: "code1",
  resourceType: "Parameters",
  parameter: [
    {
      name: "name",
      valueString: "SNOMEDCT",
    },
    {
      name: "Oid",
      valueString: "2.16.840.1.113883.6.96",
    },
    {
      name: "display",
      valueString: "Condition One",
    },
    { name: "version", valueString: "" },
  ],
};

const OPERATION_OUTCOME = {
  data: {
    resourceType: "OperationOutcome",
    issue: [
      { severity: "error", code: "processing", diagnostics: "503: down" },
    ],
  },
  success: false,
};

const OPERATION_OUTCOME_NOT_FOUND = {
  data: {
    resourceType: "OperationOutcome",
    issue: [
      {
        severity: "error",
        code: "processing",
        diagnostics: "HAPI-0971: Resource ValueSet/blah is not known",
      },
    ],
  },
  success: false,
};

describe("fetchConditionWithRetry", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    suppressConsoleLogs();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("returns the struct without retrying when the first lookup succeeds", async () => {
    mockGetVsacCondition.mockResolvedValueOnce(PARAMS_RESPONSE);

    const result = await fetchConditionWithRetry(CONDITION);

    expect(result).toEqual(EXPECTED_CONDITION_RESPONSE);
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(1);
  });

  it("retries a transient transport failure and then succeeds", async () => {
    mockGetVsacCondition
      .mockRejectedValueOnce(new Error("fetch failed"))
      .mockResolvedValueOnce(PARAMS_RESPONSE);

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();
    const response = (await promise)?.parameter;

    expect(response?.find((v) => v.name === "version")?.valueString).toBe(
      "http://vsac/version/2024",
    );
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(2);
  });

  it("retries a non-200 OperationOutcome and then succeeds", async () => {
    mockGetVsacCondition
      .mockResolvedValueOnce(OPERATION_OUTCOME)
      .mockResolvedValueOnce(PARAMS_RESPONSE);

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();

    const response = (await promise)?.parameter;

    expect(response?.find((v) => v.name === "version")?.valueString).toBe(
      "http://vsac/version/2024",
    );
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(2);
  });

  it("falls back to an empty version when VSAC keeps returning an OperationOutcome", async () => {
    mockGetVsacCondition.mockResolvedValue(OPERATION_OUTCOME);

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();

    // 1 initial attempt + VSAC_MAX_FETCH_RETRIES (3) retries, then tolerate.
    const response = (await promise)?.parameter;

    expect(response?.find((v) => v.name === "version")?.valueString).toBe("");
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(4);
  });

  it("throws immediately on a missing API key without retrying", async () => {
    mockGetVsacCondition.mockRejectedValue(
      new Error("UMLS API Key not set", { cause: MISSING_API_KEY_LITERAL }),
    );

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();

    const response = (await promise)?.parameter;
    expect(response?.find((v) => v.name === "version")?.valueString).toBe("");
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(1);
  });

  it("throws immediately without retrying when VSAC rejects the API key", async () => {
    mockGetVsacCondition.mockRejectedValue(
      new Error("VSAC rejected the UMLS API key", {
        cause: INVALID_API_KEY_LITERAL,
      }),
    );

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();

    const response = (await promise)?.parameter;
    expect(response?.find((v) => v.name === "version")?.valueString).toBe("");
    expect(mockGetVsacCondition).toHaveBeenCalledTimes(1);
  });

  it("returns empty string for version after exhausting retries on a persistent transport failure", async () => {
    mockGetVsacCondition.mockRejectedValue(new Error("fetch failed"));

    const promise = fetchConditionWithRetry(CONDITION);
    await jest.runAllTimersAsync();
    const response = (await promise)?.parameter;
    expect(response?.find((v) => v.name === "version")?.valueString).toBe("");

    expect(mockGetVsacCondition).toHaveBeenCalledTimes(4);
  });
});

describe("fetchValueSetsFromVsac", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    suppressConsoleLogs();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const mockErsdPayload = {
    oids: [EXAMPLE_VSAC_OID],
    oidToErsdResourceMap: new Map().set(EXAMPLE_VSAC_OID, "dxtc"),
    conditions: [
      {
        code: "",
        system: "",
        text: "",
        valueset_id: "",
      },
    ],
  };

  const successResponse = {
    data: ExampleVsacValueSet,
    success: true,
  };

  const expectedResult = [{ oid: EXAMPLE_VSAC_OID, vs: ExampleVsacValueSet }];

  it("returns the struct without retrying when the first lookup succeeds", async () => {
    mockGetVsacValueSet.mockResolvedValueOnce(successResponse);

    const result = await fetchValueSetsFromVsac(
      mockErsdPayload,
      10,
      VSAC_MAX_FETCH_RETRIES,
    );

    expect(result).toEqual(expectedResult);
    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(1);
  });

  it("throws after trying to query for a non-existant OID", async () => {
    mockGetVsacValueSet.mockResolvedValue(OPERATION_OUTCOME_NOT_FOUND);

    const promise = fetchValueSetsFromVsac(
      {
        ...mockErsdPayload,
        oids: ["Blah"],
      },
      10,
      VSAC_MAX_FETCH_RETRIES,
    );
    const assertion = expect(promise).rejects.toThrow(
      /VSAC fetch failed after 4 attempts/,
    );
    await jest.runAllTimersAsync();
    await assertion;

    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(4);
  });

  it("retries a transient transport failure and then succeeds", async () => {
    mockGetVsacValueSet
      .mockRejectedValueOnce(new Error("mock network blip"))
      .mockResolvedValueOnce(successResponse);

    const promise = fetchValueSetsFromVsac(
      mockErsdPayload,
      10,
      VSAC_MAX_FETCH_RETRIES,
    );
    await jest.runAllTimersAsync();

    expect(await promise).toStrictEqual(expectedResult);
    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(2);
  });

  it("throws immediately without retrying when VSAC rejects the API key", async () => {
    mockGetVsacValueSet.mockRejectedValue(
      new Error("VSAC rejected the UMLS API key", {
        cause: MISSING_API_KEY_LITERAL,
      }),
    );

    await expect(
      fetchValueSetsFromVsac(mockErsdPayload, 10, VSAC_MAX_FETCH_RETRIES),
    ).rejects.toThrow("VSAC API key invalid or missing");

    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(1);
  });

  it("throws immediately on a missing API Key", async () => {
    mockGetVsacValueSet.mockRejectedValue(
      new Error("UMLS API Key not set", { cause: INVALID_API_KEY_LITERAL }),
    );
    await expect(
      fetchValueSetsFromVsac(mockErsdPayload, 10, VSAC_MAX_FETCH_RETRIES),
    ).rejects.toThrow("VSAC API key invalid or missing");
    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(1);
  });

  it("throws after exhausting retries on a persistent transport failure", async () => {
    mockGetVsacValueSet.mockRejectedValue(new Error("fetch failed"));

    const promise = fetchValueSetsFromVsac(
      mockErsdPayload,
      10,
      VSAC_MAX_FETCH_RETRIES,
    );
    const assertion = expect(promise).rejects.toThrow(
      /VSAC fetch failed after 4 attempts/,
    );
    await jest.runAllTimersAsync();
    await assertion;

    expect(mockGetVsacValueSet).toHaveBeenCalledTimes(4);
  });
});

describe("fetchConditionsFromVsac", () => {
  beforeEach(() => {
    suppressConsoleLogs();
    mockGetVsacCondition.mockReset();
  });

  it("looks up a condition linked to several value sets only once", async () => {
    mockGetVsacCondition.mockResolvedValue(PARAMS_RESPONSE);

    const result = await fetchConditionsFromVsac([
      CONDITION,
      { ...CONDITION, valueset_id: "7654321" },
      { ...CONDITION, code: "code2" },
    ]);

    expect(mockGetVsacCondition).toHaveBeenCalledTimes(2);
    expect(result.map((c) => c.snomedCode)).toEqual(["code1", "code2"]);
  });
});
