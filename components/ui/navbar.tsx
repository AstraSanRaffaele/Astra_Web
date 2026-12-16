"use client";

import { createContext, useContext, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { ArrowRight, ChevronDown, LayoutGrid, LogOut, Menu, UserRound, X } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { canUseCalendar } from "@/app/(site)/profile/calendario-universita/_lib/eligibility";
import { PUBLIC_CALENDAR_PATH } from "@/app/(site)/profile/calendario-universita/_lib/config";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import type { Session } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import "./navbar.css";

const SiteAccess = createContext({ calendarEnabled: false, isAdmin: false, cohortYear: "" });

export function useSiteAccess() {
  return useContext(SiteAccess);
}

function getInitials(fullName: string) {
  return fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function ProfileAccess({
  name, isAdmin, userArea, adminArea, onOpen,
}: {
  name: string;
  isAdmin: boolean;
  userArea: boolean;
  adminArea: boolean;
  onOpen: () => void;
}) {
  const identity = (
    <>
      <span className="nb-avatar" aria-hidden="true">{getInitials(name) || "P"}</span>
      <span className="nb-person">Area utenti<small>{name}</small></span>
    </>
  );
  const label = `Area utenti, ${name}`;

  if (!isAdmin) {
    return (
      <Link href="/profile" className="btn-profile" aria-label={label}
        onClick={onOpen} aria-current={userArea ? "location" : undefined}>
        {identity}
      </Link>
    );
  }

  return (
    <DropdownMenu.Root modal={false} onOpenChange={open => { if (open) onOpen(); }}>
      <DropdownMenu.Trigger className="btn-profile" aria-label={label}>
        {identity}
        <ChevronDown size={15} aria-hidden="true" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Content className="nb-profile-menu" align="end" sideOffset={8}
        collisionPadding={12} aria-label="Scegli area">
        <DropdownMenu.Item asChild>
          <Link href="/profile" prefetch={false} aria-current={userArea ? "location" : undefined}>
            <UserRound size={17} aria-hidden="true" />
            Profilo
          </Link>
        </DropdownMenu.Item>
        <DropdownMenu.Item asChild>
          <Link href="/admin" prefetch={false} aria-current={adminArea ? "location" : undefined}>
            <LayoutGrid size={17} aria-hidden="true" />
            Amministrazione
          </Link>
        </DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  );
}

function readNavbarAuthCache(): {
  authReady: boolean;
  isLoggedIn: boolean;
  profileName: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem("navbar-auth-cache");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      authReady?: boolean;
      isLoggedIn?: boolean;
      profileName?: string;
    };
    return {
      authReady: parsed.authReady === true,
      isLoggedIn: parsed.isLoggedIn === true,
      profileName: typeof parsed.profileName === "string" ? parsed.profileName : "",
    };
  } catch {
    return null;
  }
}

function isLinkActive(pathname: string, href: string): boolean {
  if (!href.includes("#")) {
    return pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
  }
  return false;
}

const COMPACT_NAV_WIDTH = 1100;

export default function SiteNavigation({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const pathname = usePathname();

  const navRef = useRef<HTMLElement | null>(null);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const hasAppliedCachedAuthRef = useRef(false);
  const isSigningOutRef = useRef(false);

  const userArea = ["/profile", PUBLIC_CALENDAR_PATH, "/convenzioni-libri"].includes(pathname);
  const adminArea = pathname === "/admin" || pathname.startsWith("/admin/");
  const [calendarEnabled, setCalendarEnabled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [userCohortYear, setUserCohortYear] = useState("");

  const navLinks: [string, string][] = [
    ["Chi siamo", "/#about"],
    ["Cosa facciamo", "/#pillars"],
    ["Eventi", "/eventi"],
    ["Convenzioni", "/convenzioni"],
  ];

  const access = useMemo(() => ({
    calendarEnabled: isLoggedIn && calendarEnabled,
    isAdmin: isLoggedIn && isAdmin,
    cohortYear: isLoggedIn ? userCohortYear : "",
  }), [isLoggedIn, calendarEnabled, isAdmin, userCohortYear]);

  const toggleMenu = () => setMenuOpen((prev) => !prev);
  const closeMenu = () => setMenuOpen(false);

  const handleLogout = useCallback(async () => {
    if (isSigningOutRef.current) return;
    isSigningOutRef.current = true;

    try {
      closeMenu();

      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      setIsLoggedIn(false);
      setProfileName("");
      setIsAdmin(false);
      setCalendarEnabled(false);
      setUserCohortYear("");
      setAuthReady(true);

      hasAppliedCachedAuthRef.current = true;

      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem("navbar-auth-cache");
        window.location.replace("/");
        return;
      }

      router.replace("/");
      router.refresh();
    } catch (err) {
      console.error("Logout error:", err);
    } finally {
      isSigningOutRef.current = false;
    }
  }, [router, supabase]);

  useEffect(() => {
    const update = () => {
      setIsMobileViewport(window.innerWidth <= COMPACT_NAV_WIDTH);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (hasAppliedCachedAuthRef.current) return;
    const c = readNavbarAuthCache();
    if (!c) {
      hasAppliedCachedAuthRef.current = true;
      return;
    }
    setAuthReady(c.authReady);
    setIsLoggedIn(c.isLoggedIn);
    setProfileName(c.profileName);
    hasAppliedCachedAuthRef.current = true;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !authReady) return;
    window.sessionStorage.setItem(
      "navbar-auth-cache",
      JSON.stringify({ authReady, isLoggedIn, profileName })
    );
  }, [authReady, isLoggedIn, profileName]);

  useEffect(() => {
    let mounted = true;
    let authSequence = 0;
    let deferredAuthTimer: number | null = null;

    const isCurrent = (sequence: number) => mounted && sequence === authSequence;

    const applySignedOut = (sequence: number, clearCache: boolean) => {
      if (!isCurrent(sequence)) return;
      setIsLoggedIn(false);
      setProfileName("");
      setIsAdmin(false);
      setCalendarEnabled(false);
      setUserCohortYear("");
      setAuthReady(true);
      if (clearCache) {
        window.sessionStorage.removeItem("navbar-auth-cache");
      }
    };

    const resolveSession = async (
      session: Session | null,
      sequence: number,
      clearCacheWhenSignedOut: boolean,
    ) => {
      try {
        const user = session?.user;
        if (!user) {
          applySignedOut(sequence, clearCacheWhenSignedOut);
          return;
        }

        const { data: profile } = await supabase
          .from("profiles")
          .select("role, anno_di_laurea, facolta, corso_di_laurea")
          .eq("id", user.id)
          .maybeSingle();
        if (!isCurrent(sequence)) return;

        const fullName = [user.user_metadata?.nome, user.user_metadata?.cognome]
          .filter(Boolean)
          .join(" ")
          .trim();
        setIsLoggedIn(true);
        setIsAdmin(profile?.role === "admin");
        setCalendarEnabled(canUseCalendar(profile));
        setUserCohortYear(String(profile?.anno_di_laurea ?? ""));
        setProfileName(fullName || user.email || "Profilo");
        setAuthReady(true);
      } catch {
        applySignedOut(sequence, clearCacheWhenSignedOut);
      }
    };

    const deferSessionResolution = (session: Session | null) => {
      const sequence = ++authSequence;
      if (deferredAuthTimer !== null) {
        window.clearTimeout(deferredAuthTimer);
      }
      deferredAuthTimer = window.setTimeout(() => {
        deferredAuthTimer = null;
        void resolveSession(session, sequence, true);
      }, 0);
    };

    const loadUser = async () => {
      const sequence = ++authSequence;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!isCurrent(sequence)) return;
        await resolveSession(session, sequence, false);
      } catch {
        applySignedOut(sequence, false);
      }
    };

    void loadUser();
    const updateCalendarEntry = (event: Event) => {
      if (event instanceof CustomEvent) setCalendarEnabled(event.detail === true);
    };
    window.addEventListener("astra:calendar-eligibility", updateCalendarEntry);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "INITIAL_SESSION") return;
      deferSessionResolution(session);
    });

    return () => {
      mounted = false;
      authSequence += 1;
      if (deferredAuthTimer !== null) {
        window.clearTimeout(deferredAuthTimer);
      }
      window.removeEventListener("astra:calendar-eligibility", updateCalendarEntry);
      subscription.unsubscribe();
    };
  }, [supabase]);

  useEffect(() => {
    closeMenu();
  }, [isLoggedIn, pathname]);

  useEffect(() => {
    if (!isMobileViewport) closeMenu();
  }, [isMobileViewport]);

  useEffect(() => {
    if (!menuOpen) return;

    const closeOutside = (event: Event) => {
      if (!navRef.current?.contains(event.target as Node)) closeMenu();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        hamburgerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [menuOpen]);

  const menuVisible = menuOpen && isMobileViewport;
  const navigation = (
    <ul className="nb-links">
      {navLinks.map(([label, href]) => (
        <li key={href}>
          <Link
            prefetch={false}
            href={href}
            onClick={closeMenu}
            className="nav-item"
            aria-current={isLinkActive(pathname, href) ? "page" : undefined}
          >
            {label}
            <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <nav ref={navRef} aria-label="Navigazione principale" className="site-navbar"
        data-scrolled={scrolled}>
        <Link href="/" className="nb-brand" onClick={closeMenu}
          aria-label="ASTRA San Raffaele, pagina iniziale">
          <Image src="/logo.png" width={96} height={96} alt="" />
        </Link>
        <div className="nb-desktop">{navigation}</div>
        <div className="nb-actions">
          {!authReady ? (
            <span className="nb-skeleton" aria-hidden="true" />
          ) : isLoggedIn ? (
            <>
              <ProfileAccess name={profileName || "Profilo"} isAdmin={isAdmin}
                userArea={userArea} adminArea={adminArea} onOpen={closeMenu} />
              <button type="button" onClick={handleLogout} className="btn-logout" aria-label="Esci">
                <LogOut size={14} aria-hidden="true" /> <span>Esci</span>
              </button>
            </>
          ) : (
            <Link prefetch={false} href="/login" className="nb-login" onClick={closeMenu}>
              Accedi <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )}
          <button type="button" ref={hamburgerRef} onClick={toggleMenu}
            className="hamburger-btn nb-compact" aria-label={menuVisible ? "Chiudi menu" : "Apri menu"}
            aria-expanded={menuVisible} aria-controls={menuVisible ? "mobile-menu" : undefined}>
            {menuVisible ? <X size={18} aria-hidden="true" /> : <Menu size={18} aria-hidden="true" />}
          </button>
        </div>
        {menuVisible && (
          <>
            <div className="nb-backdrop" onClick={closeMenu} aria-hidden="true" />
            <div id="mobile-menu">
              {navigation}
            </div>
          </>
        )}
      </nav>

      {userArea && (
        <nav className="personal-nav" aria-label="Area utenti">
          <Link href="/profile" aria-current={pathname === "/profile" ? "page" : undefined}>Profilo</Link>
          {calendarEnabled && (
            <Link href={PUBLIC_CALENDAR_PATH} prefetch={false}
              aria-current={pathname === PUBLIC_CALENDAR_PATH ? "page" : undefined}>Calendario</Link>
          )}
          <Link href="/convenzioni-libri" prefetch={false}
            aria-current={pathname === "/convenzioni-libri" ? "page" : undefined}>Libri</Link>
        </nav>
      )}
      <SiteAccess.Provider value={access}>{children}</SiteAccess.Provider>
    </>
  );
}
