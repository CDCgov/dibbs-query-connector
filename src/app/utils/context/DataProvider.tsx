"use client";

import {
  createContext,
  Dispatch,
  SetStateAction,
  useContext,
  useState,
} from "react";
import { SelectedQueryDetails } from "@/app/(pages)/queryBuilding/querySelection/utils";
import { EMPTY_QUERY_SELECTION } from "@/app/(pages)/queryBuilding/utils";

export interface DataContextValue {
  data: unknown;
  setData: (data: unknown) => void;
  selectedQuery: SelectedQueryDetails | undefined;
  setSelectedQuery: Dispatch<SetStateAction<SelectedQueryDetails>>;
}

export const DataContext = createContext<DataContextValue | undefined>(
  undefined,
);

/**
 * @param root0
 * @param root0.children - React children
 * @returns - The data provider component.
 */
export function DataContextProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [data, setData] = useState<unknown | null>(null);
  const [selectedQuery, setSelectedQuery] = useState<SelectedQueryDetails>(
    EMPTY_QUERY_SELECTION,
  );

  return (
    <DataContext.Provider
      value={{
        data,
        setData,
        selectedQuery,
        setSelectedQuery,
      }}
    >
      {children}
    </DataContext.Provider>
  );
}

/**
 * Helper function to load a QueryExectionContext, throwing if the component is improperly wrapped.
 * @throws If function isn't properly wrapped in a QueryExectionContextProvider
 * @returns QueryExectionContext
 */
export function loadDataContext() {
  const dataContext = useContext(DataContext);

  if (!dataContext) {
    throw Error("Page needs to be used in a DataContextProvider");
  }

  return dataContext;
}

export default DataContextProvider;
