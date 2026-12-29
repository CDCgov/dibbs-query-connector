import "./ui/styles/styles.scss";
import Header from "./ui/components/header/header";
import Footer from "./ui/components/footer/footer";
import { Metadata } from "next";
import Page from "./ui/components/page/page";
import { auth } from "@/auth";
import SessionTimeout, {
  IDLE_TIMEOUT_MSEC,
  PROMPT_TIMEOUT_MSEC,
} from "./ui/components/sessionTimeout/sessionTimeout";
import { returnPredefinedSessionObject } from "./utils/auth";
import { headers } from "next/headers";
import QueryExecutionContextProvider from "./utils/context/QueryExecutionProvider";
import LayoutContextProvider from "./utils/context/LayoutProvider";
import DataContextProvider from "./utils/context/DataProvider";

// Intercept mocked requests in e2e tests
if (process.env.RUN_FETCH_INTERCEPTOR === "true") {
  const { setupFetchInterceptor } =
    await import("request-mocking-protocol/fetch");

  console.log("Setting up fetch interceptor");
  setupFetchInterceptor(() => headers());
}

/**
 * Establishes the layout for the application.
 * @param props - Props for the component.
 * @param props.children - The children to render.
 * @returns - The root layout component.
 */
export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Initializes user session on server side for the first load
  // if session does not exists then session object remains null
  const session =
    process.env.AUTH_DISABLED === "true"
      ? returnPredefinedSessionObject()
      : await auth();

  const runtimeConfig = {
    AUTH_DISABLED: process.env.AUTH_DISABLED || "false",
  };

  return (
    <html lang="en">
      <body>
        <main className="application-container">
          <LayoutContextProvider
            runtimeConfig={runtimeConfig}
            session={session}
          >
            <DataContextProvider
              runtimeConfig={runtimeConfig}
              session={session}
            >
              <SessionTimeout
                idleTimeMsec={IDLE_TIMEOUT_MSEC}
                promptTimeMsec={PROMPT_TIMEOUT_MSEC}
              />
              <QueryExecutionContextProvider>
                <Header session={session} />
                <Page showSiteAlert={process.env.DEMO_MODE === "true"}>
                  {children}
                </Page>
              </QueryExecutionContextProvider>
              <Footer />
            </DataContextProvider>
          </LayoutContextProvider>
        </main>
      </body>
    </html>
  );
}

export const metadata: Metadata = {
  title: "Query Connector",
  description: "Data collection made easier",
};
