import { screen } from "@testing-library/react";
import { renderWithUser, RootProviderMock } from "@/app/tests/unit/setup";
import QueryExecutionContextProvider from "@/app/utils/context/QueryExecutionProvider";
import Query from "@/app/(pages)/query/page";
import { QueryStep } from "@/constants";
import Header from "./header";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/query",
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    children,
    onClick,
    title,
  }: React.PropsWithChildren<{ onClick: () => void; title: string }>) => (
    <button onClick={onClick} title={title}>
      {children}
    </button>
  ),
}));

jest.mock("@/app/backend/session-management", () => ({ signOut: jest.fn() }));

jest.mock("@/app/backend/fhir-servers/service", () => ({
  getFhirServerNames: jest.fn().mockResolvedValue(["Test Server"]),
}));

jest.mock(
  "@/app/ui/components/withAuth/WithAuth",
  () =>
    ({ children }: React.PropsWithChildren) => <div>{children}</div>,
);

// Stub the steps so the tests only exercise navigation between them.
jest.mock("@/app/(pages)/query/components/searchForm/SearchForm", () => ({
  __esModule: true,
  default: ({ setQueryStep }: { setQueryStep: (step: QueryStep) => void }) => (
    <button onClick={() => setQueryStep("patient-results")}>
      Submit search
    </button>
  ),
}));
jest.mock("@/app/(pages)/query/components/PatientSearchResults", () => ({
  __esModule: true,
  default: () => <div>Patient results step</div>,
}));
jest.mock("@/app/(pages)/query/components/SelectQuery", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/app/(pages)/query/components/ResultsView", () => ({
  __esModule: true,
  default: () => null,
}));

// Mirrors the root layout: one provider around both the header and the page.
const App = ({ showQueryPage = true }: { showQueryPage?: boolean }) => (
  <RootProviderMock currentPage="/query">
    <QueryExecutionContextProvider>
      <Header session={null} />
      {showQueryPage && <Query />}
    </QueryExecutionContextProvider>
  </RootProviderMock>
);

async function renderOnPatientResults() {
  const view = renderWithUser(<App />);
  await view.user.click(screen.getByRole("button", { name: "Submit search" }));
  expect(screen.getByText("Patient results step")).toBeInTheDocument();
  return view;
}

function expectSearchStep() {
  expect(
    screen.getByRole("button", { name: "Submit search" }),
  ).toBeInTheDocument();
  expect(screen.queryByText("Patient results step")).not.toBeInTheDocument();
}

describe("header navigation to the query page", () => {
  it("returns to the search step when 'Run a query' is clicked", async () => {
    const { user } = await renderOnPatientResults();
    await user.click(screen.getByRole("button", { name: "Run a query" }));
    expectSearchStep();
  });

  it("returns to the search step when the logo is clicked", async () => {
    const { user } = await renderOnPatientResults();
    await user.click(screen.getByTitle("Query Connector"));
    expectSearchStep();
  });

  it("starts at the search step after leaving the query page and coming back", async () => {
    const { rerender } = await renderOnPatientResults();
    rerender(<App showQueryPage={false} />);
    rerender(<App />);
    expectSearchStep();
  });
});
