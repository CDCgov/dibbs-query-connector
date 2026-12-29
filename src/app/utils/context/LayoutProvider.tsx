"use client";

import { createContext, ReactNode, useContext, useState } from "react";
import { SessionProvider } from "next-auth/react";
import { PageType } from "@/constants";
import { ToastConfigOptions } from "../../ui/designSystem/toast/Toast";
import { Session } from "next-auth";

const REFRESH_INTERVAL_MINS = 15;

export interface LayoutContextValue {
  currentPage: PageType | string | null;
  setCurrentPage: (currentPage: PageType | string | null) => void;
  toastConfig: ToastConfigOptions | null;
  setToastConfig: (config: ToastConfigOptions) => void;
  runtimeConfig?: Record<string, string>;
}

export const LayoutContext = createContext<LayoutContextValue | undefined>(
  undefined,
);

/**
 * Context provider for application-wide settings
 * @param root0 - Children
 * @param root0.children - Children
 * @param root0.runtimeConfig - env variables that are needed at runtime
 * @param root0.session - user session retrieved on the server on first render
 * @returns - The data provider component.
 */
export function LayoutContextProvider({
  children,
  runtimeConfig,
  session,
}: {
  children: ReactNode;
  runtimeConfig: Record<string, string>;
  session: Session | null;
}) {
  const [currentPage, setCurrentPage] = useState<PageType | string | null>(
    null,
  );
  const [toastConfig, setToastConfig] = useState<ToastConfigOptions | null>(
    null,
  );

  return (
    <LayoutContext.Provider
      value={{
        currentPage,
        setCurrentPage,
        toastConfig,
        setToastConfig,
        runtimeConfig,
      }}
    >
      <SessionProvider
        session={session}
        refetchInterval={REFRESH_INTERVAL_MINS * 60}
        refetchOnWindowFocus={false}
      >
        {children}
      </SessionProvider>
    </LayoutContext.Provider>
  );
}

/**
 * Helper function to load a layout context, throwing if the component is improperly wrapped.
 * @throws If function isn't properly wrapped in a LayoutContextProvider
 * @returns Layout context
 */
export function loadLayoutContext() {
  const layoutContext = useContext(LayoutContext);

  if (!layoutContext) {
    throw Error("Page needs to be used in a LayoutContextProvider");
  }

  return layoutContext;
}

export default LayoutContextProvider;
