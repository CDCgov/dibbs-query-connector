"use client";

import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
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

export default QueryExecutionContextProvider;
