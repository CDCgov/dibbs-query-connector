"use client";

import QuerySelection from "./querySelection/QuerySelection";
import { BuildStep } from "@/constants";
import { useState, useEffect } from "react";
import BuildFromTemplates from "./buildFromTemplates/BuildFromTemplates";
import { loadDataContext } from "@/app/utils/context/DataProvider";
import WithAuth from "@/app/ui/components/withAuth/WithAuth";
import { loadLayoutContext } from "@/app/utils/context/LayoutProvider";

/**
 * Component for Query Building Flow
 * @returns The Query Building component flow
 */
const QueryBuilding: React.FC = () => {
  const { setCurrentPage, setToastConfig } = loadLayoutContext();
  const { selectedQuery } = loadDataContext();

  const [buildStep, setBuildStep] = useState<BuildStep>("selection");

  useEffect(() => {
    setCurrentPage(buildStep);
  }, [buildStep]);

  useEffect(() => {
    if (selectedQuery?.pageMode) {
      setBuildStep(selectedQuery.pageMode as BuildStep);
    }

    setToastConfig({
      position: "bottom-left",
      stacked: true,
      hideProgressBar: true,
    });
  }, []);

  return (
    <WithAuth>
      {buildStep === "selection" && (
        <QuerySelection setBuildStep={setBuildStep} />
      )}
      {buildStep !== "selection" && (
        <BuildFromTemplates buildStep={buildStep} setBuildStep={setBuildStep} />
      )}
    </WithAuth>
  );
};

export default QueryBuilding;
