"use client";

import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useState,
} from "react";
import { BuildStep } from "@/constants";
import { CustomUserQuery } from "@/app/models/entities/query";

export interface QueryBuildingContextValue {
  queries: CustomUserQuery[] | undefined;
  setQueries: Dispatch<SetStateAction<CustomUserQuery[] | undefined>>;
  buildStep: BuildStep;
  setBuildStep: Dispatch<SetStateAction<BuildStep>>;
}

export const QueryBuildingContext = createContext<
  QueryBuildingContextValue | undefined
>(undefined);

/**
 * Context for Query Building pages
 * @param param0
 * @param param0.children - React nodes to receive context information
 * @returns Context provider for Query Building flow
 */
export function QueryBuildingContextProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [buildStep, setBuildStep] = useState<BuildStep>("selection");
  const [queries, setQueries] = useState<CustomUserQuery[] | undefined>();

  return (
    <QueryBuildingContext.Provider
      value={{
        queries,
        setQueries,
        buildStep,
        setBuildStep,
      }}
    >
      {children}
    </QueryBuildingContext.Provider>
  );
}

export default QueryBuildingContextProvider;
