"use client";

import React, { useContext, useEffect, useRef, useState } from "react";
import { Button, Icon } from "@trussworks/react-uswds";
import styles from "./header.module.scss";
import { metadata } from "@/constants";
import classNames from "classnames";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { getPagesInSettingsMenu, PAGES } from "@/app/utils/page-routes";
import { UserRole } from "@/app/models/entities/users";
import { isAuthDisabledClientCheck } from "@/app/utils/client-auth";
import { signOut } from "@/app/backend/session-management";
import { Session } from "next-auth";
import { QueryExecutionContext } from "@/app/utils/context/QueryExecutionProvider";
import { LayoutContext } from "@/app/utils/context/LayoutProvider";

interface HeaderProps {
  session: Session | null;
}
/**
 * Produces the header.
 * @param param0 - param
 * @param param0.session - whether user is logged in
 * @returns The HeaderComponent component.
 */
const HeaderComponent: React.FC<HeaderProps> = ({ session }) => {
  const layoutContext = useContext(LayoutContext);
  const queryContext = useContext(QueryExecutionContext);

  if (!queryContext || !layoutContext) {
    throw Error(
      "This page needs to be used in a QueryExecutionContext and LayoutContext",
    );
  }

  const isAuthDisabled = isAuthDisabledClientCheck(
    layoutContext?.runtimeConfig,
  );
  const { setQueryStep } = queryContext;

  const menuRef = useRef<HTMLDivElement>(null);
  const [showMenu, setShowMenu] = useState(false);
  const router = useRouter();
  const pathname = usePathname();

  const isLoggedIn = session !== null || isAuthDisabled;

  const userRole = isAuthDisabled
    ? UserRole.SUPER_ADMIN
    : session?.user?.role || "";

  const outsideMenuClick = (event: MouseEvent) => {
    if (
      showMenu &&
      menuRef.current &&
      !menuRef.current.contains(event.target as Node)
    ) {
      setShowMenu(false);
    }
  };

  useEffect(() => {
    document.addEventListener("mousedown", outsideMenuClick);
    return () => {
      document.removeEventListener("mousedown", outsideMenuClick);
    };
  }, [showMenu]);

  const handleSignOut = async () => {
    if (isAuthDisabled) {
      router.push(PAGES.LANDING);
    } else {
      setShowMenu(false);
      await signOut({ redirectTo: PAGES.LANDING });
    }
  };

  const toggleMenuDropdown = () => {
    setShowMenu(!showMenu);
  };

  const landingPage =
    isAuthDisabled || isLoggedIn ? PAGES.QUERY : PAGES.LANDING;

  const menuPages = getPagesInSettingsMenu(userRole as UserRole).filter(
    (page) => page.path !== PAGES.QUERY,
  );

  return (
    <header className="usa-header usa-header--basic">
      <div
        className={classNames(
          "usa-nav-container grid-container",
          styles.headerContainer,
        )}
      >
        <div className={classNames("grid-row", styles.headerRow)}>
          <div className="mobile-lg:grid-col-6">
            <Link
              className={`display-flex flex-align-center text-white-important text-decoration-none font-weight-normal-important`}
              href={landingPage}
              title={metadata.title}
              onClick={() => {
                setQueryStep("search");
              }}
            >
              <span className={styles.siteLogoImage}>
                <svg
                  className={styles.siteLogoImage}
                  path="./../../styles/assets/logo.svg"
                ></svg>
              </span>
              <span className={styles.siteLogoText}>{metadata.title}</span>
            </Link>
          </div>
          <div className={classNames("mobile-lg:grid-col-6 ")}>
            {isLoggedIn && (
              <div
                className={classNames(
                  styles.buttonContainer,
                  "display-flex flex-align-center flex-justify-end",
                )}
                style={{ height: "100%" }}
              >
                <Button
                  secondary
                  onClick={() => {
                    router.push(PAGES.QUERY);
                    setQueryStep("search");
                  }}
                  className={classNames(
                    styles.runQueryBtn,
                    "margin-bottom-0 margin-right-2",
                  )}
                  type={"button"}
                >
                  Run a query
                </Button>
                <button
                  onClick={toggleMenuDropdown}
                  className={classNames(
                    styles.menuButton,
                    "usa-accordion__button",
                    "usa-nav__link",
                    "usa-current",
                  )}
                  aria-expanded="false"
                  aria-controls="dropdown-menu"
                  data-testid="menu-button"
                >
                  <Icon.Settings
                    className="usa-icon text-white"
                    size={3}
                    aria-label="Gear icon indicating settings menu"
                  />
                </button>
              </div>
            )}
          </div>
        </div>
        {showMenu && (
          <div ref={menuRef} className={styles.menuDropdownContainer}>
            <ul
              id="dropdown-menu"
              data-testid="dropdown-menu"
              className={classNames("usa-nav__submenu", styles.menuDropdown)}
            >
              {menuPages.map((page) => (
                <li key={page.path} className={styles.menuItem}>
                  <button
                    type="button"
                    className={classNames(
                      styles.menuItem__button,
                      "usa-button--unstyled",
                    )}
                    onClick={() => {
                      if (pathname === page.path) {
                        location.reload();
                      } else {
                        router.push(page.path);
                      }
                      setShowMenu(false);
                    }}
                  >
                    {page.name}
                  </button>
                </li>
              ))}
              {!isAuthDisabled && (
                <li className={styles.menuItem}>
                  <button
                    className={classNames(styles.menuItem__button)}
                    onClick={async () => await handleSignOut()}
                  >
                    Sign out
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
    </header>
  );
};

export default HeaderComponent;
