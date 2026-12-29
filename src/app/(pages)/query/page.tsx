"use client";
import React, { Suspense, useContext, useEffect, useState } from "react";

import ResultsView from "./components/ResultsView";
import PatientSearchResults from "./components/PatientSearchResults";
import SearchForm from "./components/searchForm/SearchForm";
import SelectQuery from "./components/SelectQuery";
import { QueryStep, PatientSearchFormValues } from "@/constants";
import StepIndicator, {
  CUSTOMIZE_QUERY_STEPS,
} from "./components/stepIndicator/StepIndicator";
import { Patient } from "fhir/r4";
import WithAuth from "@/app/ui/components/withAuth/WithAuth";
import {
  PatientDiscoveryResponse,
  PatientRecordsResponse,
} from "@/app/backend/query-execution/actions";
import { getFhirServerNames } from "@/app/backend/fhir-servers/service";
import Skeleton from "react-loading-skeleton";
import QueryExecutionContextProvider, {
  QueryExecutionContext,
} from "@/app/utils/context/QueryExecutionProvider";
import { CustomUserQuery } from "@/app/models/entities/query";
import { LayoutContext } from "@/app/utils/context/LayoutProvider";

const blankUserQuery = {
  queryId: "",
  queryName: "",
  conditionsList: [],
  valuesets: [],
};
/**
 * Client side parent component for the query page. Based on the queryStep, it will display the search
 * form, the results of the query, or the multiple patients view.
 * @returns - The Query component.
 */
const Query: React.FC = () => {
  const layoutContext = useContext(LayoutContext);
  const queryContext = useContext(QueryExecutionContext);

  if (!queryContext || !layoutContext) {
    throw Error(
      "Page needs to be used in a LayoutContext and a QueryExecutionContext",
    );
  }

  const { setCurrentPage } = layoutContext;
  const { queryStep, setQueryStep } = queryContext;

  const [selectedQuery, setSelectedQuery] = useState<CustomUserQuery>(
    structuredClone(blankUserQuery),
  );

  const [loading, setLoading] = useState<boolean>(false);
  const [fhirServer, setFhirServer] = useState<string>("");
  const [fhirServers, setFhirServers] = useState<string[]>([]);
  const [uncertainMatchError, setUncertainMatchError] =
    useState<boolean>(false);

  async function fetchFHIRServerNames() {
    const servers = await getFhirServerNames();
    setFhirServers(servers);
    setFhirServer(servers[0]);
  }

  useEffect(() => {
    fetchFHIRServerNames();
  }, []);

  // update the current page details when switching between querySteps,
  // so the SiteAlert displays the correct content
  useEffect(() => {
    setCurrentPage(queryStep);
  }, [queryStep]);

  const [searchFormValues, setSearchFormValues] =
    useState<PatientSearchFormValues>();
  const [patientDiscoveryQueryResponse, setPatientDiscoveryQueryResponse] =
    useState<PatientDiscoveryResponse>();
  const [patientForQuery, setPatientForQueryResponse] = useState<Patient>();
  const [resultsQueryResponse, setResultsQueryResponse] =
    useState<PatientRecordsResponse>();

  const queryStepToCssContainerMap: { [queryStep in QueryStep]: string } = {
    search: "main-container",
    "patient-results": "main-container__wide",
    "select-query": "main-container",
    results: "main-container__wide",
  };

  return (
    <WithAuth>
      {Object.keys(CUSTOMIZE_QUERY_STEPS).includes(queryStep) && (
        <StepIndicator
          headingLevel="h4"
          className="stepper-container"
          curStep={queryStep}
        />
      )}
      <div className={queryStepToCssContainerMap[queryStep]}>
        {/* Step 1 */}
        {queryStep === "search" && (
          <Suspense fallback={<SearchFormFallback />}>
            <SearchForm
              setQueryStep={setQueryStep}
              setLoading={setLoading}
              setPatientDiscoveryQueryResponse={
                setPatientDiscoveryQueryResponse
              }
              fhirServers={fhirServers}
              selectedFhirServer={fhirServer}
              setFhirServer={setFhirServer}
              setUncertainMatchError={setUncertainMatchError}
              initialValues={searchFormValues}
              setSearchFormValues={setSearchFormValues}
            />
          </Suspense>
        )}

        {/* Step 2 */}
        {queryStep === "patient-results" && (
          <PatientSearchResults
            patients={
              Array.isArray(patientDiscoveryQueryResponse)
                ? patientDiscoveryQueryResponse
                : []
            }
            goBack={() => {
              setQueryStep("search");
            }}
            setQueryStep={setQueryStep}
            setPatientForQueryResponse={setPatientForQueryResponse}
            loading={loading}
            uncertainMatchError={uncertainMatchError}
          />
        )}

        {/* Step 3 */}
        {queryStep === "select-query" && selectedQuery && (
          <SelectQuery
            goBack={() => {
              setQueryStep("patient-results");
            }}
            goForward={() => setQueryStep("results")}
            patientForQuery={patientForQuery}
            patientDiscoveryResponse={patientDiscoveryQueryResponse}
            setResultsQueryResponse={setResultsQueryResponse}
            fhirServer={fhirServer}
            fhirServers={fhirServers}
            setFhirServer={setFhirServer}
            setLoading={setLoading}
            selectedQuery={selectedQuery}
            setSelectedQuery={setSelectedQuery}
          />
        )}

        {/* Step 4 */}
        {queryStep === "results" && (
          <ResultsView
            selectedQuery={selectedQuery}
            patientRecordsResponse={resultsQueryResponse}
            goBack={() => {
              setQueryStep("select-query");
            }}
            goToBeginning={() => {
              setSearchFormValues(undefined);
              setQueryStep("search");
            }}
            loading={loading}
            fhirServer={fhirServer}
          />
        )}
      </div>
    </WithAuth>
  );
};

const SearchFormFallback = () => {
  return (
    <>
      <Skeleton className="margin-bottom-1" width={720} height={50} />
      <Skeleton className="margin-bottom-1" width={720} height={50} />
      <Skeleton className="margin-bottom-1" width={720} height={150} />
      <Skeleton width={720} height={750} />
    </>
  );
};

const QueryContainer: React.FC = () => {
  return (
    <QueryExecutionContextProvider>
      <Query />
    </QueryExecutionContextProvider>
  );
};

export default QueryContainer;
