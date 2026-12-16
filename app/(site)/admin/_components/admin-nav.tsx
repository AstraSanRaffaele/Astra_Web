"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, CalendarDays, ChartNoAxesColumn, Contact, GraduationCap, LayoutDashboard, ListChecks, Store, Users, type LucideIcon } from "lucide-react";
import styles from "../workspace.module.css";

const icons: Record<string, LucideIcon> = {
  home: LayoutDashboard, convenzioni: Store, libri: BookOpen, eventi: CalendarDays,
  rsvp: ListChecks, utenti: Users, replicarank: ChartNoAxesColumn, matricole: GraduationCap, monitor: Contact, teachers: CalendarDays,
};

export default function AdminNav({ links }: { links: { id: string; href: string; label: string }[] }) {
  const path = usePathname();
  return (
    <nav className={styles.nav} aria-label="Sezioni amministrazione">
      <span>Amministrazione</span>
      {links.map(({ id, href, label }) => {
        const Icon = icons[id] ?? LayoutDashboard;
        return (
          <Link key={href} href={href} prefetch={false} aria-current={path === href ? "page" : undefined}>
            <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
