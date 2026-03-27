import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

type Theme = "light" | "dark";

interface ThemeCtx {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
}

const Ctx = createContext<ThemeCtx>({
  theme: "dark",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => {
    if (typeof window === "undefined") return "dark";
    return (localStorage.getItem("vault-theme") as Theme) || "dark";
  });

  const apply = useCallback((t: Theme) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("vault-theme", t);
  }, []);

  useEffect(() => {
    apply(theme);
  }, [theme, apply]);

  const setTheme = useCallback(
    (t: Theme) => {
      setThemeState(t);
      apply(t);
    },
    [apply],
  );

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";

    // Inject view-transition CSS
    let style = document.getElementById("theme-vt") as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = "theme-vt";
      document.head.appendChild(style);
    }
    style.textContent = `
      ::view-transition-group(root) {
        animation-duration: 0.7s;
        animation-timing-function: cubic-bezier(0.16, 1, 0.3, 1);
      }
      ::view-transition-new(root) {
        animation-name: vt-reveal;
      }
      ::view-transition-old(root) {
        animation: none;
        z-index: -1;
      }
      @keyframes vt-reveal {
        from { clip-path: circle(0% at var(--vt-x, 50%) var(--vt-y, 50%)); }
        to   { clip-path: circle(150% at var(--vt-x, 50%) var(--vt-y, 50%)); }
      }
    `;

    const doSwitch = () => {
      setThemeState(next);
      apply(next);
    };

    if (!document.startViewTransition) {
      doSwitch();
      return;
    }

    document.startViewTransition(doSwitch);
  }, [theme, apply]);

  return (
    <Ctx.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </Ctx.Provider>
  );
}

export function useTheme() {
  return useContext(Ctx);
}
