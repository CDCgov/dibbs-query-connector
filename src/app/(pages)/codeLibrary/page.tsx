"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import classNames from "classnames";
import {
  Alert,
  AlertText,
  Button,
  Icon,
  Pagination,
  Select,
} from "@trussworks/react-uswds";
import styles from "./codeLibrary.module.scss";
import { loadDataContext } from "@/app/utils/context/DataProvider";
import WithAuth from "@/app/ui/components/withAuth/WithAuth";
import Backlink from "@/app/ui/designSystem/backLink/Backlink";
import SearchField from "@/app/ui/designSystem/searchField/SearchField";
import Table from "@/app/ui/designSystem/table/Table";
import { DibbsValueSet } from "@/app/models/entities/valuesets";
import { CustomCodeStep, emptyFilterSearch, emptyValueSet } from "./utils";
import {
  ConditionsMap,
  EMPTY_MEDICAL_RECORD_SECTIONS,
  formatDiseaseDisplay,
} from "../queryBuilding/utils";
import Highlighter from "react-highlight-words";
import Skeleton from "react-loading-skeleton";
import {
  formatCodeSystemPrefix,
  formatStringToSentenceCase,
} from "@/app/utils/format-service";
import DropdownFilter, { FilterCategories } from "./components/DropdownFilter";
import CustomValueSetForm from "./components/CustomValueSetForm";
import { User } from "@/app/models/entities/users";
import { useSession } from "next-auth/react";
import { getUserByUsername } from "@/app/backend/user-management";
import {
  deleteCustomValueSet,
  getValueSetsPaginated,
  getConceptsByValueSetId,
  getValueSetCreators,
} from "@/app/backend/custom-code-service";
import dynamic from "next/dynamic";
import type { ModalProps, ModalRef } from "../../ui/designSystem/modal/Modal";
import { showToastConfirmation } from "@/app/ui/designSystem/toast/Toast";
import {
  getConditionsData,
  getSavedQueryById,
} from "@/app/backend/query-building/service";
import {
  insertCustomValuesetsIntoQuery,
  insertCustomValueSet,
} from "@/app/backend/custom-code-service";
import { QueryTableResult } from "../queryBuilding/utils";
import Checkbox from "@/app/ui/designSystem/checkbox/Checkbox";
import { useSaveQueryAndRedirect } from "@/app/backend/query-building/useSaveQueryAndRedirect";
import { EMPTY_CONCEPT_TYPE } from "../queryBuilding/utils";
import { NestedQuery } from "../queryBuilding/utils";
import { QCPagedResponse } from "@/app/models/responses/collections";
import { csvRow } from "@/app/api/csv/route";
import { DibbsConceptType } from "@/app/models/entities/valuesets";
import { CodeSystemOptions, CodeSystemOptionsMap } from "./utils";
import { Concept } from "@/app/models/entities/concepts";
import { loadLayoutContext } from "@/app/utils/context/LayoutProvider";

/**
 * Component for Query Building Flow
 * @returns The Query Building component flow
 */
const CodeLibrary: React.FC = () => {
  const { selectedQuery, setSelectedQuery } = loadDataContext();
  const { currentPage: layoutPage, setToastConfig } = loadLayoutContext();

  const [loading, setLoading] = useState<boolean>(true);
  const [customCodeStep, setCustomCodeStep] = useState<CustomCodeStep>(
    (selectedQuery?.pageMode as CustomCodeStep) || "manage",
  );
  const [prevPage, setPrevPage] = useState("");
  const { data: session } = useSession();
  const username = session?.user?.username || "";
  const [currentUser, setCurrentUser] = useState<User>();

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const [textSearch, setTextSearch] = useState<string>("");
  const [filterSearch, setFilterSearch] =
    useState<FilterCategories>(emptyFilterSearch);
  const [showFilters, setShowFilters] = useState(false);
  const filterCount = Object.entries(filterSearch).filter(([key, val]) => {
    // since creators holds an array of values, make sure it's actually empty, since
    // empty arrays resolve truthy
    if (key == "creators") {
      return val && Object.keys(val)[0] !== "" && Object.values(val).length > 0;
    }
    return val !== "";
  }).length;
  const [isFiltered, setIsFiltered] = useState(false);

  const [conditionDetailsMap, setConditionsDetailsMap] =
    useState<ConditionsMap>();
  const [pagedResult, setPagedResult] =
    useState<QCPagedResponse<DibbsValueSet> | null>(null);
  const [allCreators, setAllCreators] = useState<string[]>([]);
  const [activeValueSet, setActiveValueSet] =
    useState<DibbsValueSet>(emptyValueSet);
  const [activeValueSetConcepts, setActiveValueSetConcepts] = useState<
    Concept[]
  >([]);
  const [conceptsLoading, setConceptsLoading] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const modalRef = useRef<ModalRef>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const activeRowRef = useRef<HTMLElement>(null);

  const Modal = dynamic<ModalProps>(
    () => import("../../ui/designSystem/modal/Modal").then((mod) => mod.Modal),
    { ssr: false },
  );

  // get the query data from the context
  const queryName = selectedQuery?.queryName ?? "query";

  // ---------- checkbox management state --------- //
  // Get custom value sets from context (assume structure: queryData.custom = { [valueSetId]: DibbsValueSet })
  const [customCodeIds, setCustomCodeIds] = useState<{
    [vsId: string]: DibbsValueSet;
  }>({});
  // initialize any existing custom value sets
  useEffect(() => {
    if (!selectedQuery?.queryId) return;
    getSavedQueryById(selectedQuery.queryId).then(
      (query: QueryTableResult | undefined) => {
        // Only hydrate previous selections
        const queryCustom =
          (query?.queryData?.custom as {
            [vsId: string]: DibbsValueSet & { includeValueSet?: boolean };
          }) || {};
        setCustomCodeIds(queryCustom);
      },
    );
  }, [selectedQuery?.queryId]);

  const handleValueSetToggle = (vsId: string, checked: boolean) => {
    setCustomCodeIds((prev) => {
      const valueSet =
        prev[vsId] ??
        (activeValueSet?.valueSetId === vsId
          ? { ...activeValueSet, concepts: activeValueSetConcepts }
          : pagedResult?.items.find((vs) => vs.valueSetId === vsId));
      if (!valueSet) return prev;
      const concepts =
        valueSet.concepts.length > 0
          ? valueSet.concepts
          : activeValueSet?.valueSetId === vsId
            ? activeValueSetConcepts
            : [];
      return {
        ...prev,
        [vsId]: {
          ...valueSet,
          includeValueSet: checked,
          concepts: concepts.map((c) => ({ ...c, include: checked })),
        },
      };
    });
  };

  const handleConceptToggle = (
    vsId: string,
    code: string,
    checked: boolean,
  ) => {
    setCustomCodeIds((prev) => {
      const vs = prev[vsId];
      if (!vs) {
        // Seed only the toggled concept
        const concepts =
          activeValueSet?.valueSetId === vsId ? activeValueSetConcepts : [];
        const baseVs =
          activeValueSet?.valueSetId === vsId
            ? activeValueSet
            : pagedResult?.items.find((v) => v.valueSetId === vsId);
        if (!baseVs) return prev;
        return {
          ...prev,
          [vsId]: {
            ...baseVs,
            includeValueSet: checked,
            concepts: concepts.map((c) =>
              c.code === code
                ? { ...c, include: checked }
                : { ...c, include: false },
            ),
          },
        };
      } else {
        // Update only the toggled concept
        const newConcepts = vs.concepts.map((c) =>
          c.code === code ? { ...c, include: checked } : c,
        );
        const includeValueSet = newConcepts.some((c) => c.include);
        return {
          ...prev,
          [vsId]: {
            ...vs,
            includeValueSet,
            concepts: newConcepts,
          },
        };
      }
    });
  };

  const handleAddToQuery = async () => {
    // TODO: add toasts here to make the redirect better for users
    if (!selectedQuery?.queryId || !currentUser) return null;
    const setsToAdd = Object.values(customCodeIds).filter(
      (vs) => vs.includeValueSet, // don't add if we've checked and then un-checked
    );

    // don't insert if there's nothing new to add
    const result =
      setsToAdd.length > 0
        ? await insertCustomValuesetsIntoQuery(
            currentUser.id,
            setsToAdd,
            selectedQuery.queryId,
          )
        : { success: true };

    // even if we didn't insert new valuesets, we still need to shape and return the existing query
    if (result.success) {
      const updatedQuery = await getSavedQueryById(selectedQuery.queryId);
      const medicalRecordSections =
        updatedQuery?.medicalRecordSections || EMPTY_MEDICAL_RECORD_SECTIONS;
      let constructedQuery: NestedQuery = {};
      if (updatedQuery?.queryData) {
        Object.entries(
          updatedQuery.queryData as Record<
            string,
            Record<string, DibbsValueSet>
          >,
        ).forEach(([conditionId, valueSetMap]) => {
          constructedQuery[conditionId] = structuredClone(EMPTY_CONCEPT_TYPE);
          Object.entries(valueSetMap).forEach(([vsId, dibbsVs]) => {
            constructedQuery[conditionId][dibbsVs.dibbsConceptType][vsId] =
              dibbsVs;
          });
        });
      }

      if (updatedQuery && setSelectedQuery) {
        setSelectedQuery(updatedQuery);
      }
      showToastConfirmation({ body: "The query has been saved." });
      return { constructedQuery, medicalRecordSections };
    } else {
      showToastConfirmation({ body: "Failed to add codes", variant: "error" });
      return null;
    }
  };

  const totalPages = pagedResult?.totalPages ?? 0;

  const buildFilterParams = useCallback(() => {
    const creatorKey = Object.keys(filterSearch.creators)[0];
    const creatorNames =
      creatorKey && creatorKey !== ""
        ? Object.values(filterSearch.creators).flat().filter(Boolean)
        : undefined;

    return {
      pageIndex: currentPage - 1,
      pageSize: itemsPerPage,
      textSearch: debouncedSearch || undefined,
      category: filterSearch.category || undefined,
      codeSystem: filterSearch.codeSystem || undefined,
      creatorNames:
        creatorNames && creatorNames.length > 0 ? creatorNames : undefined,
    };
  }, [currentPage, itemsPerPage, debouncedSearch, filterSearch]);

  const fetchPage = useCallback(async () => {
    try {
      const result = await getValueSetsPaginated(buildFilterParams());
      setPagedResult(result);
      if (result.items.length > 0) {
        setActiveValueSet(result.items[0]);
      } else {
        setActiveValueSet(emptyValueSet);
        setActiveValueSetConcepts([]);
      }
    } catch (error) {
      console.error(`Failed to fetch paginated value sets: ${error}`);
    }
  }, [buildFilterParams]);

  async function handleCustomCodeStepChange(newStep: CustomCodeStep) {
    if (newStep == "manage" || newStep == "select") {
      await fetchPage();
      setCustomCodeStep(newStep);
    } else {
      setCustomCodeStep(newStep);
    }
  }

  // ---------- useEffects ----------- //
  // --------------------------------- //

  // update the current page details when switching between build steps
  useEffect(() => {
    setPrevPage(layoutPage || "");
  }, [customCodeStep]);

  // debounce text search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(textSearch);
    }, 300);
    return () => clearTimeout(timer);
  }, [textSearch]);

  // reset to page 1 when filters or search change
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch, filterSearch]);

  // fetch paginated value sets when page/filters change
  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  // update isFiltered flag
  useEffect(() => {
    const filtered = Object.entries(filterSearch).some(([key, val]) => {
      if (key == "creators") {
        return !!val && Object.values(val).flat().length > 0;
      }
      return val !== "";
    });
    setIsFiltered(debouncedSearch !== "" || filtered);
  }, [debouncedSearch, filterSearch]);

  // fetch value sets on page load
  useEffect(() => {
    setToastConfig({
      position: "bottom-left",
      stacked: true,
      hideProgressBar: true,
    });

    async function fetchInitialData() {
      try {
        const [currentUserResult, conditionsResult, creators] =
          await Promise.all([
            getUserByUsername(username),
            getConditionsData(),
            getValueSetCreators(),
          ]);
        setCurrentUser(currentUserResult.items[0]);
        setConditionsDetailsMap(conditionsResult.conditionIdToNameMap);
        setAllCreators(creators);
        setLoading(false);
      } catch (error) {
        console.error(`Failed to fetch initial data: ${error}`);
      }
    }

    fetchInitialData();
  }, []);

  // load concepts on-demand when active value set changes
  useEffect(() => {
    if (!activeValueSet?.valueSetId) {
      setActiveValueSetConcepts([]);
      return;
    }

    let cancelled = false;
    setConceptsLoading(true);

    getConceptsByValueSetId(activeValueSet.valueSetId)
      .then((concepts) => {
        if (!cancelled) {
          setActiveValueSetConcepts(concepts);
          setConceptsLoading(false);
        }
      })
      .catch((error) => {
        if (!cancelled) {
          console.error(`Failed to fetch concepts: ${error}`);
          setActiveValueSetConcepts([]);
          setConceptsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeValueSet?.valueSetId]);

  // ---- page interaction/display ---- //
  // --------------------------------- //
  const saveQueryAndRedirect = useSaveQueryAndRedirect();

  async function goBack() {
    const savedQuery = await handleAddToQuery();
    selectedQuery &&
      savedQuery &&
      saveQueryAndRedirect(
        savedQuery.constructedQuery,
        savedQuery.medicalRecordSections,
        selectedQuery?.queryName,
        "/queryBuilding",
        prevPage,
      );
  }

  const formatConditionDisplay = (conditionId: string) => {
    const conditionDetails =
      conditionId && conditionDetailsMap?.[conditionId].name;

    return conditionDetails ? formatDiseaseDisplay(conditionDetails) : "";
  };

  const formatValueSetDetails = (vs: DibbsValueSet) => {
    // extracts the system name from its url
    const system = vs.system ? formatCodeSystemPrefix(vs.system) : "";

    // capitalizes the first letter and removes the last 's' from the type
    const conceptType = vs.dibbsConceptType
      ? `${formatStringToSentenceCase(vs.dibbsConceptType).slice(0, -1)} ${
          !!system ? " • " : ""
        }`
      : "";

    // matches conditionId to its string value and strips (disease) from the end of the name
    const condition = vs.conditionId
      ? `${formatConditionDisplay(vs.conditionId)} ${
          !!conceptType ? " • " : ""
        } `
      : "";

    return `${condition} ${conceptType} ${system}`;
  };

  const handleListenerEvents = (vs: DibbsValueSet) => {
    function handleKeyPress(event: KeyboardEvent) {
      if (event.key == "Enter" || event.code == "Space") {
        const targetRow = event.target as HTMLElement;
        const targetVS = pagedResult?.items.find(
          (vs) => vs.valueSetId == targetRow.id.replace("vsTableRow--", ""),
        );

        if (targetVS) setActiveValueSet(targetVS);
      }
    }

    activeRowRef.current = document.getElementById(
      `vsTableRow--${vs.valueSetId}`,
    );

    activeRowRef.current?.addEventListener("keyup", handleKeyPress);

    // Cleanup
    return () => {
      activeRowRef.current?.removeEventListener("keyup", handleKeyPress);
    };
  };

  const renderValueSetRows = () => {
    return (pagedResult?.items ?? []).map((vs, _i) => {
      const vsState = customCodeIds[vs.valueSetId];
      const concepts = vsState?.concepts || [];
      const checkedCount = concepts.filter((c) => c.include).length;
      const totalCount = concepts.length;
      const allChecked = checkedCount === totalCount && totalCount > 0;
      const minusState = checkedCount > 0 && checkedCount < totalCount;

      return (
        <tr
          id={`vsTableRow--${vs.valueSetId}`}
          tabIndex={0}
          key={vs.valueSetId}
          className={classNames(
            styles.valueSetTable__tableBody_row,
            vs?.valueSetId == activeValueSet?.valueSetId
              ? styles.activeValueSet
              : "",
          )}
          onFocus={() => handleListenerEvents(vs)}
          onClick={() => setActiveValueSet(vs)}
        >
          <td>
            {customCodeStep === "select" && (
              <Checkbox
                id={`valueset-checkbox-${vs.valueSetId}`}
                checked={allChecked}
                isMinusState={minusState}
                onChange={(e) => {
                  e.stopPropagation();
                  handleValueSetToggle(vs.valueSetId, e.target.checked);
                }}
                aria-label={`Select value set ${vs.valueSetName}`}
                className={styles.valueSetCheckbox}
              />
            )}
            <div className={styles.valueSetTable__tableBody_row_details}>
              <Highlighter
                className={styles.valueSetTable__tableBody_row_valueSetName}
                highlightClassName="searchHighlight"
                searchWords={[textSearch]}
                autoEscape={true}
                textToHighlight={vs.valueSetName}
              />
              <Highlighter
                className={styles.valueSetTable__tableBody_row_valueSetDetails}
                highlightClassName="searchHighlight"
                searchWords={[textSearch]}
                autoEscape={true}
                textToHighlight={formatValueSetDetails(vs)}
              />
              {vs.userCreated && (
                <Highlighter
                  className={styles.valueSetTable__tableBody_row_customValueSet}
                  highlightClassName="searchHighlight"
                  searchWords={[textSearch]}
                  autoEscape={true}
                  textToHighlight={`Created by ${vs.author}`}
                />
              )}
            </div>
            <div>
              <Icon.NavigateNext
                aria-label="Right chevron indicating additional content"
                size={4}
              />
            </div>
          </td>
        </tr>
      );
    });
  };

  const handleDeleteValueSet = async () => {
    if (!activeValueSet) {
      return;
    }
    setLoading(true);
    try {
      const result = await deleteCustomValueSet(activeValueSet);

      if (result.success) {
        await fetchPage();
        const creators = await getValueSetCreators();
        setAllCreators(creators);
        showToastConfirmation({
          body: `Value set "${activeValueSet.valueSetName}" successfully deleted.`,
        });
      } else {
        showToastConfirmation({
          variant: "error",
          body: `Error: Could not remove value set "${activeValueSet.valueSetName}"`,
        });
      }
    } catch (e) {
      console.error(e);
      showToastConfirmation({
        variant: "error",
        body: `Error: Could not remove value set "${activeValueSet.valueSetName}"`,
      });
    } finally {
      modalRef.current?.toggleModal();
      setLoading(false);
    }
  };

  const totalItems = pagedResult?.totalItems ?? 0;

  const paginationText = `Showing ${
    totalPages === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1
  } -
  ${Math.min(currentPage * itemsPerPage, totalItems)} of
  ${totalItems} value sets ${isFiltered ? `(filtered)` : ""}`;

  const valueSetSource =
    activeValueSet?.author == "CSTE Steward"
      ? "the CSTE"
      : activeValueSet?.author == "Center for Public Health Innovation"
        ? "CPHI"
        : activeValueSet?.author;

  // CSV upload handling
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [csvError, setCsvError] = useState<string>("");

  function triggerCsvPicker() {
    csvInputRef.current?.click();
  }

  type ImportGroupKey = string; // `${vsName}||${category}||${systemLabel}`

  function toTypeStrict(label: string): DibbsConceptType | undefined {
    const t = (label || "").trim().toLowerCase();
    if (t === "labs") return "labs";
    if (t === "conditions") return "conditions";
    if (t === "medications") return "medications";
    return undefined;
  }

  function toSystemUri(label: string): string | null {
    const t = (label || "").trim().toLowerCase();
    if (CodeSystemOptionsMap[t]) return CodeSystemOptionsMap[t];
    const exact = CodeSystemOptions.find((uri) => uri.toLowerCase() === t);
    return exact ?? null;
  }

  // exact, strongly-typed CSV row after normalization
  type NormalizedRow = {
    "value set name": string;
    category: string;
    "code system": string;
    code: string;
    display: string;
  };

  const normalizedConstant = (s: string) => s.trim().toLowerCase();
  const normStr = (s: string | undefined) => (s ?? "").trim();

  function normalizeCsvRows(
    rows: csvRow[],
  ): { ok: true; rows: NormalizedRow[] } | { ok: false; error: string } {
    if (!rows || rows.length === 0)
      return { ok: false, error: "CSV contained no rows" };

    const first = rows[0];
    const keys = Object.keys(first);

    const map: Record<keyof NormalizedRow, string> = {
      "value set name": "",
      category: "",
      "code system": "",
      code: "",
      display: "",
    };

    for (const k of keys) {
      const kn = normalizedConstant(k);
      if (kn === "value set name") map["value set name"] = k;
      else if (kn === "category") map["category"] = k;
      else if (kn === "code system") map["code system"] = k;
      else if (kn === "code") map["code"] = k;
      else if (kn === "display") map["display"] = k;
    }

    if (
      !map["value set name"] ||
      !map["category"] ||
      !map["code system"] ||
      !map["code"] ||
      !map["display"]
    ) {
      return {
        ok: false,
        error:
          "CSV headers must include: value set name, category, code system, code, display",
      };
    }

    const out: NormalizedRow[] = rows.map((r) => ({
      "value set name": normStr(r[map["value set name"]]),
      category: normStr(r[map["category"]]),
      "code system": normStr(r[map["code system"]]),
      code: normStr(r[map["code"]]),
      display: normStr(r[map["display"]]),
    }));

    return { ok: true, rows: out };
  }

  function groupNormalizedRows(rows: NormalizedRow[]) {
    const groups = new Map<
      ImportGroupKey,
      { vsName: string; cat: string; sys: string; concepts: Concept[] }
    >();

    for (const r of rows) {
      const vsName = r["value set name"];
      const cat = r["category"];
      const sys = r["code system"];
      const code = r["code"];
      const display = r["display"];

      if (!vsName || !cat || !sys) continue;
      if (!code && !display) continue;

      const key: ImportGroupKey = `${vsName}||${cat}||${sys}`;
      const entry = groups.get(key) ?? { vsName, cat, sys, concepts: [] };
      entry.concepts.push({ code, display, include: true });
      groups.set(key, entry);
    }

    const valueSets: DibbsValueSet[] = [];
    for (const g of groups.values()) {
      const t = toTypeStrict(g.cat);
      const sysUri = toSystemUri(g.sys);
      if (!t || !sysUri || g.concepts.length === 0) {
        continue;
      }
      valueSets.push({
        ...emptyValueSet,
        valueSetName: g.vsName,
        dibbsConceptType: t,
        system: sysUri,
        concepts: g.concepts,
      });
    }
    return valueSets;
  }

  async function importCsvValueSets(rows: csvRow[]) {
    // 1) Normalize headers/rows into a strict shape
    const normalized = normalizeCsvRows(rows);
    if (!normalized.ok) {
      setCsvError(normalized.error);
      return;
    }

    // 2) Group & build value sets (strictly typed)
    const errors: string[] = [];
    normalized.rows.forEach((r, i) => {
      const rowNo = i + 2;
      if (!toTypeStrict(r.category)) {
        errors.push(
          `Row ${rowNo}: unsupported category "${r.category}" (labs, conditions, medications).`,
        );
      }
      if (!toSystemUri(r["code system"])) {
        errors.push(
          `Row ${rowNo}: unsupported code system "${
            r["code system"]
          }" (use one of: ${Object.keys(CodeSystemOptionsMap).join(
            ", ",
          )} or an exact supported URI).`,
        );
      }
      if (!r.code) {
        errors.push(`Row ${rowNo}: must include "code"`);
      }
    });

    if (errors.length) {
      setCsvError(
        `Your CSV contains unsupported values:\n- ${errors.join("\n- ")}`,
      );
      showToastConfirmation({
        body: "CSV contains unsupported values. No value sets were imported.",
        variant: "error",
      });
      return;
    }

    const valueSets = groupNormalizedRows(normalized.rows);
    if (valueSets.length === 0) {
      setCsvError("No valid value sets found in CSV");
      return;
    }

    // 3) Save each valueset via existing insertCustomValueSet
    const results: {
      name: string;
      ok: boolean;
      id?: string;
      error?: string;
    }[] = [];
    for (const vs of valueSets) {
      try {
        const res = await insertCustomValueSet(
          vs as DibbsValueSet,
          currentUser?.id as string,
        );
        results.push({
          name: vs.valueSetName,
          ok: !!res.success,
          id: res.id,
          error: res.success ? undefined : "Failed to save",
        });
      } catch (e: unknown) {
        const message = e instanceof Error ? e.message : String(e);
        results.push({
          name: vs.valueSetName,
          ok: false,
          error: message,
        });
      }
    }

    const okCount = results.filter((r) => r.ok).length;
    const failCount = results.length - okCount;

    if (okCount > 0) {
      showToastConfirmation({
        body: `Imported ${okCount} of ${results.length} value set(s) successfully.`,
      });

      const creators = await getValueSetCreators();
      setAllCreators(creators);
      const me =
        currentUser?.firstName && currentUser?.lastName
          ? `${currentUser.firstName} ${currentUser.lastName}`
          : `${currentUser?.username ?? ""}`;

      setFilterSearch({
        ...emptyFilterSearch,
        creators: me ? { [me]: [me] } : {},
      });
    }

    if (failCount > 0) {
      showToastConfirmation({
        body: `Failed to import ${failCount} value set(s).`,
        variant: "error",
      });
      console.warn(
        "Import failures:",
        results.filter((r) => !r.ok),
      );
    }

    // 4) After import, go back to manage view (single-form UI isn't built for multi-preview)
    const me =
      currentUser?.firstName && currentUser?.lastName
        ? `${currentUser.firstName} ${currentUser.lastName}`
        : `${currentUser?.username ?? ""}`;

    setFilterSearch({
      ...emptyFilterSearch,
      creators: me ? { [me]: [me] } : {},
    });
    setCustomCodeStep("manage");
  }

  async function handleCsvFile(file: File) {
    setCsvError("");
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/csv/", { method: "POST", body: fd });
    const json: { rows?: csvRow[]; error?: string } = await res.json();
    if (!res.ok || !json.rows) {
      setCsvError(json.error || "Failed to parse CSV");
      return;
    }
    await importCsvValueSets(json.rows);
  }

  // ------------ render ------------ //
  // -------------------------------- //
  return (
    <WithAuth>
      {(customCodeStep == "manage" || customCodeStep == "select") && (
        <div
          className={classNames("main-container__wide", styles.mainContainer)}
        >
          <div className={styles.header}>
            {customCodeStep !== "manage" && (
              <Backlink
                onClick={goBack}
                label={`Back to ${
                  prevPage == "condition" ? "Create query" : "templates"
                }`}
              />
            )}
            <h1 className={styles.header__title}>
              {customCodeStep == "manage"
                ? "Manage codes"
                : `Select codes for "${queryName}"`}
            </h1>
            {customCodeStep == "select" && (
              <div className={styles.header__subtitle}>
                Check the box to add the value set or code to the query.
              </div>
            )}
            <Alert
              type="warning"
              noIcon={false}
              className={classNames("info-alert")}
            >
              <AlertText>
                Value sets are an organizational structure for easy management
                of codes. Every code belongs to a value set.
              </AlertText>
            </Alert>
          </div>
          <div className={classNames(styles.controls)}>
            <div className={styles.searchFilter}>
              <SearchField
                id="librarySearch"
                placeholder={"Search"}
                className={styles.search}
                onChange={(e) => {
                  e.preventDefault();
                  setTextSearch(e.target.value);
                }}
              />
              <div
                className={classNames(
                  styles.applyFilters,
                  filterCount > 0 ? styles.applyFilters_active : "",
                )}
              >
                <Button
                  type="button"
                  ref={filterButtonRef}
                  unstyled
                  className={classNames(
                    styles.applyFilters,
                    filterCount > 0 ? styles.applyFilters_active : "",
                  )}
                  onClick={() => {
                    setShowFilters(true);
                  }}
                >
                  <Icon.FilterList
                    className="usa-icon qc-filter"
                    size={3}
                    aria-label="Icon indicating a menu with filter options"
                    role="button"
                  />
                  {filterCount <= 0
                    ? "Filters"
                    : `${filterCount} ${
                        filterCount > 1 ? `filters` : `filter`
                      } applied`}
                </Button>
                {showFilters && (
                  <DropdownFilter
                    focusRef={dropdownRef}
                    filterCount={filterCount}
                    loading={loading}
                    setShowFilters={setShowFilters}
                    filterSearch={filterSearch}
                    setFilterSearch={setFilterSearch}
                    allCreators={allCreators}
                    currentUser={currentUser as User}
                    setTriggerFocus={() => {
                      if (filterButtonRef.current) {
                        filterButtonRef.current.focus();
                      }
                    }}
                  />
                )}
              </div>
            </div>
            {customCodeStep == "manage" && (
              <div>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleCsvFile(f);
                      e.currentTarget.value = "";
                    }
                  }}
                />
                <Button
                  type="button"
                  secondary
                  className={styles.button}
                  onClick={(e) => {
                    e.preventDefault();
                    triggerCsvPicker();
                  }}
                >
                  Upload CSV
                </Button>
                <Button
                  type="button"
                  className={styles.button}
                  onClick={() => handleCustomCodeStepChange("create")}
                >
                  Add value set
                </Button>
                <div className="padding-top-1 padding-right-1 display-flex flex-justify-end">
                  <Button
                    type="button"
                    unstyled
                    aria-label="Download sample CSV."
                    onClick={() => {
                      window.open("/CustomValueSetSample.csv", "_blank");
                    }}
                  >
                    Download sample CSV
                  </Button>
                </div>
                {csvError && (
                  <div className={styles.errorMessage} role="alert">
                    <Icon.Error
                      aria-label="warning icon indicating an error is present"
                      className={styles.errorMessage}
                    />
                    {csvError}
                  </div>
                )}
              </div>
            )}
            {customCodeStep == "select" && (
              <>
                <p>
                  <em>Don't see your code listed? </em>
                  <Button
                    type="button"
                    unstyled
                    className={styles.manageCodesLink}
                    onClick={() => {
                      handleCustomCodeStepChange("manage");
                    }}
                  >
                    Manage codes
                  </Button>
                </p>
                <Button
                  type="button"
                  // TODO: What contexts should it actually be disabled?
                  // disabled={
                  //   !customCodeIds || Object.keys(customCodeIds).length <= 0
                  // }
                  className={styles.button}
                  onClick={async () => {
                    const result = await handleAddToQuery();
                    if (!result || !result.constructedQuery) return;
                    await saveQueryAndRedirect(
                      result.constructedQuery,
                      result.medicalRecordSections,
                      queryName,
                      "/queryBuilding",
                      "valueset",
                    );
                  }}
                >
                  Next: Update query
                </Button>
              </>
            )}
          </div>
          <div className={styles.content}>
            <div className={styles.resultsContainer}>
              <div className={styles.content__left}>
                <Table
                  scrollable
                  className={classNames(
                    "display-flex flex-row",
                    styles.valueSetTable,
                  )}
                >
                  <thead
                    className={classNames(
                      "display-flex flex-column",
                      styles.valueSetTable__header,
                    )}
                  >
                    <tr className={styles.valueSetTable__header_sectionHeader}>
                      <th>{"Value set".toLocaleUpperCase()}</th>
                    </tr>
                  </thead>
                  <tbody
                    className={classNames(
                      styles.overflowScroll,
                      styles.valueSetTable__tableBody,
                    )}
                    data-testid={
                      customCodeStep === "manage"
                        ? "table-valuesets-manage"
                        : "table-valuesets-select"
                    }
                  >
                    {loading && !pagedResult ? (
                      <tr
                        className={styles.valueSetTable__tableBody_row}
                        data-testid={"loading-skeleton"}
                      >
                        <td>
                          <Skeleton
                            containerClassName={styles.skeletonContainer}
                            className={styles.skeleton}
                            count={6}
                          />
                        </td>
                      </tr>
                    ) : !loading && totalItems === 0 ? (
                      <tr
                        className={
                          styles.valueSetTable__tableBody_row_noResults
                        }
                      >
                        <td>No results found.</td>
                      </tr>
                    ) : (
                      renderValueSetRows()
                    )}
                  </tbody>
                </Table>
              </div>

              <div className={styles.content__right}>
                {activeValueSet && (
                  <Table
                    className={classNames(
                      "display-flex flex-row",
                      styles.conceptsTable,
                    )}
                  >
                    <thead
                      className={classNames(
                        "display-flex flex-column",
                        styles.conceptsTable__header,
                      )}
                    >
                      {customCodeStep == "manage" && (
                        <>
                          {!activeValueSet.userCreated ? (
                            <tr className={styles.lockedForEdits}>
                              <th>
                                <Icon.Lock
                                  role="button"
                                  className="qc-lock"
                                ></Icon.Lock>
                                {`This value set comes from ${valueSetSource} and cannot be
                          modified.`}
                              </th>
                            </tr>
                          ) : (
                            <tr
                              className={
                                styles.conceptsTable__header_sectionHeader
                              }
                            >
                              <th>
                                <Button
                                  type="button"
                                  secondary
                                  onClick={() =>
                                    handleCustomCodeStepChange("edit")
                                  }
                                >
                                  {activeValueSetConcepts.length <= 0
                                    ? "Add codes"
                                    : "Edit codes"}
                                </Button>
                                <Button
                                  type="button"
                                  unstyled
                                  onClick={() =>
                                    modalRef.current?.toggleModal()
                                  }
                                >
                                  Delete value set
                                </Button>
                              </th>
                            </tr>
                          )}
                        </>
                      )}
                      {customCodeStep == "select" && (
                        <tr
                          className={styles.valueSetTable__header_sectionHeader}
                        >
                          <th>{"Codes".toLocaleUpperCase()}</th>
                        </tr>
                      )}
                      {conceptsLoading ? (
                        <tr className={styles.noCodesAvailable}>
                          <th>
                            <Skeleton count={3} />
                          </th>
                        </tr>
                      ) : activeValueSetConcepts.length == 0 ? (
                        <tr className={styles.noCodesAvailable}>
                          <th>There are no codes available.</th>
                        </tr>
                      ) : (
                        <tr className={styles.columnHeaders}>
                          <th>Code</th>
                          <th>Name</th>
                        </tr>
                      )}
                    </thead>
                    <tbody
                      className={classNames(
                        activeValueSet?.userCreated
                          ? styles.overflowScroll
                          : styles.overflowScroll_headerLocked,
                        styles.conceptsTable__tableBody,
                      )}
                      data-testid="table-codes"
                    >
                      {customCodeStep == "manage" &&
                        !conceptsLoading &&
                        activeValueSetConcepts.map((concept) => (
                          <tr
                            tabIndex={0}
                            key={concept.code}
                            className={classNames(
                              styles.conceptsTable__tableBody_row,
                            )}
                          >
                            <td className={styles.valueSetCode}>
                              <Highlighter
                                highlightClassName="searchHighlight"
                                searchWords={[textSearch]}
                                autoEscape={true}
                                textToHighlight={concept.code}
                              />
                            </td>
                            <td>
                              <Highlighter
                                highlightClassName="searchHighlight"
                                searchWords={[textSearch]}
                                autoEscape={true}
                                textToHighlight={concept.display}
                              />
                            </td>
                          </tr>
                        ))}
                      {customCodeStep == "select" &&
                        !conceptsLoading &&
                        activeValueSetConcepts.map((concept) => {
                          const checked = !!customCodeIds[
                            activeValueSet.valueSetId
                          ]?.concepts?.find(
                            (c) => c.code === concept.code && c.include,
                          );
                          return (
                            <tr
                              tabIndex={0}
                              key={concept.code}
                              className={classNames(
                                styles.conceptsTable__tableBody_row,
                              )}
                            >
                              <td className={styles.valueSetCode}>
                                <div className={styles.conceptRowInline}>
                                  <Checkbox
                                    id={`concept-checkbox-${activeValueSet.valueSetId}-${concept.code}`}
                                    checked={checked}
                                    onChange={(e) => {
                                      handleConceptToggle(
                                        activeValueSet.valueSetId,
                                        concept.code,
                                        e.target.checked,
                                      );
                                    }}
                                    aria-label={`Select code ${concept.code}`}
                                  />
                                  <Highlighter
                                    highlightClassName="searchHighlight"
                                    searchWords={[textSearch]}
                                    autoEscape={true}
                                    textToHighlight={concept.code}
                                  />
                                </div>
                              </td>
                              <td>
                                <Highlighter
                                  highlightClassName="searchHighlight"
                                  searchWords={[textSearch]}
                                  autoEscape={true}
                                  textToHighlight={concept.display}
                                />
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </Table>
                )}
              </div>
            </div>

            <div className={styles.paginationContainer}>
              <span>{paginationText}</span>
              {totalPages > 0 && (
                <Pagination
                  className={styles.pagination}
                  pathname="/codeLibrary"
                  totalPages={totalPages <= 0 ? 1 : totalPages}
                  currentPage={currentPage}
                  onClickNext={() =>
                    setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                  }
                  onClickPrevious={() =>
                    setCurrentPage((prev) => Math.max(prev - 1, 1))
                  }
                  onClickPageNumber={(event, page) => {
                    event.preventDefault();
                    setCurrentPage(page);
                  }}
                />
              )}
              <div className={styles.itemsPerPageContainer}>
                <label htmlFor="valueSetsPerPage">Value sets per page</label>
                <Select
                  name="valueSetsPerPage"
                  id="valueSetsPerPage"
                  value={itemsPerPage}
                  className={styles.itemsPerPageDropdown}
                  onChange={(e) => {
                    setItemsPerPage(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                >
                  <option value="10">10</option>
                  <option value="25">25</option>
                  <option value="50">50</option>
                </Select>
              </div>
            </div>
          </div>
        </div>
      )}
      {(customCodeStep == "create" || customCodeStep == "edit") && (
        <CustomValueSetForm
          customCodeStep={customCodeStep}
          setCustomCodeStep={handleCustomCodeStepChange}
          activeValueSet={
            activeValueSet?.userCreated
              ? { ...activeValueSet, concepts: activeValueSetConcepts }
              : emptyValueSet
          }
        />
      )}
      <Modal
        id="delete-vs-modal"
        heading="Delete value set"
        modalRef={modalRef}
        buttons={[
          {
            text: "Delete value set",
            type: "button" as const,
            id: "delete-vs-confirm",
            className: classNames("usa-button", "usa-button--destructive"),
            onClick: handleDeleteValueSet,
          },
          {
            text: "Cancel",
            type: "button" as const,
            id: "delete-vs-cancel",
            className: classNames("usa-button usa-button--secondary"),
            onClick: () => modalRef.current?.toggleModal(),
          },
        ]}
      >
        {`Are you sure you want to delete the value set "${activeValueSet?.valueSetName}?" This action cannot be undone`}
      </Modal>
    </WithAuth>
  );
};

export default CodeLibrary;
