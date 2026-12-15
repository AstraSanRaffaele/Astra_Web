"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!element || motion.matches || !("IntersectionObserver" in window)) return;

    // Leave content visible before hydration and if the user tabs or jumps to it.
    let animation: Animation | undefined;
    let firstEntry = true;
    const observer = new IntersectionObserver(([entry]) => {
      const initial = firstEntry;
      firstEntry = false;
      if (!entry.isIntersecting) return;
      observer.disconnect();
      if (initial || motion.matches || element.matches(":focus-within")) return;
      animation = element.animate(
        [{ opacity: 0, transform: "translateY(36px)" }, { opacity: 1, transform: "none" }],
        { duration: 800, delay: delay * 1000, easing: "cubic-bezier(.4,0,.2,1)", fill: "backwards" },
      );
    }, { rootMargin: "0px 0px 40px" });
    const cancel = () => animation?.cancel();
    observer.observe(element);
    element.addEventListener("focusin", cancel);
    motion.addEventListener("change", cancel);
    return () => {
      observer.disconnect();
      cancel();
      element.removeEventListener("focusin", cancel);
      motion.removeEventListener("change", cancel);
    };
  }, [delay]);

  return <div ref={ref}>{children}</div>;
}
