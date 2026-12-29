"use client";

import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useContext,
  useState,
} from "react";
import { QueryStep } from "@/constants";

export interface QueryExecutionContextValue {
  queryStep: QueryStep;
  setQueryStep: Dispatch<SetStateAction<QueryStep>>;
}

export const QueryExecutionContext = createContext<
  QueryExecutionContextValue | undefined
>(undefined);

/**
 * Context provider for the Query Execution flow that centralizes navigation and state information across the four views.
 * @param root0
 * @param root0.children - React node to receive Context
 * @returns a Context provider for the query execution flow.
 */
export function QueryExecutionContextProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [queryStep, setQueryStep] = useState<QueryStep>("search");

  return (
    <QueryExecutionContext.Provider
      value={{
        queryStep,
        setQueryStep,
      }}
    >
      {children}
    </QueryExecutionContext.Provider>
  );
}

/**
 * Helper function to load a QueryExectionContext, throwing if the component is improperly wrapped.
 * @throws If function isn't properly wrapped in a QueryExectionContextProvider
 * @returns QueryExectionContext
 */
export function loadQueryExectionContext() {
  const queryContext = useContext(QueryExecutionContext);

  if (!queryContext) {
    throw Error("Page needs to be used in a QueryExecutionContextProvider");
  }

  return queryContext;
}

export default QueryExecutionContextProvider;
