"use client";

import {
  createContext,
  Dispatch,
  ReactNode,
  SetStateAction,
  useContext,
  useState,
} from "react";
import { SessionProvider } from "next-auth/react";
import { Session } from "next-auth";
import { SelectedQueryDetails } from "@/app/(pages)/queryBuilding/querySelection/utils";
import { EMPTY_QUERY_SELECTION } from "@/app/(pages)/queryBuilding/utils";

const REFRESH_INTERVAL_MINS = 15;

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
 *
 * @param root0 - Children
 * @param root0.children - Children
 * @param root0.runtimeConfig - env variables that are needed at runtime
 * @param root0.session - user session retrieved on the server on first render
 * @returns - The data provider component.
 */
export function DataContextProvider({
  children,
  session,
}: {
  children: ReactNode;
  runtimeConfig: Record<string, string>;
  session: Session | null;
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
      <SessionProvider
        session={session}
        refetchInterval={REFRESH_INTERVAL_MINS * 60}
        refetchOnWindowFocus={false}
      >
        {children}
      </SessionProvider>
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
