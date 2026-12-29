"use client";
import { useEffect, useContext } from "react";
import { ToastContainer } from "react-toastify";
import { usePathname } from "next/navigation";
import { AppProgressBar as ProgressBar } from "next-nprogress-bar";
import SiteAlert from "../../designSystem/SiteAlert";
import { ToastConfigOptions } from "../../designSystem/toast/Toast";
import "react-loading-skeleton/dist/skeleton.css";
import styles from "./page.module.scss";
import { LayoutContext } from "@/app/utils/context/LayoutProvider";

export type PageProps = {
  children: React.ReactNode;
  showSiteAlert: boolean;
};

const toastDefault: ToastConfigOptions = {
  position: "bottom-left",
  stacked: false,
  hideProgressBar: false,
  icon: false,
};

/**
 * A wrapper component that makes certain styles, configs, and components available to all
 * pages in the app.
 * @param root0 - params
 * @param root0.children - The unique component(s) that render the page's content
 * @param root0.showSiteAlert - Whether to show the demo-mode PII disclaimer banner
 * @returns A Page wrapper component
 */
const Page: React.FC<PageProps> = ({ children, showSiteAlert }) => {
  const layoutContext = useContext(LayoutContext);
  const path = usePathname();

  if (!layoutContext) {
    throw Error("Page needs to be used in a LayoutContext");
  }
  const { setCurrentPage } = layoutContext;

  // sets the current path/page in context accessible throughout the app
  useEffect(() => {
    setCurrentPage(path);
  }, [path]);

  const templateString = `<div class="bar ${
    showSiteAlert ? styles.progressBar__alert : styles.progressBar
  }"role="bar"></div>`;

  const toastOptions = layoutContext?.toastConfig ?? toastDefault;
  return (
    <>
      {showSiteAlert && <SiteAlert page={layoutContext?.currentPage} />}
      <div className={styles.pageContainer}>
        <ToastContainer
          position={toastOptions.position}
          stacked={toastOptions.stacked}
          hideProgressBar={toastOptions.hideProgressBar}
          icon={false}
        />
        <ProgressBar
          height="8px"
          options={{
            easing: "ease-in-out",
            showSpinner: false,
            template: templateString,
          }}
          startPosition={0.15}
          shouldCompareComplexProps={true}
          disableSameURL={true}
          delay={200} // if the page loads faster than this, the bar won't render
        />
        {children}
      </div>
    </>
  );
};

export default Page;
