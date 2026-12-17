import type { ReactNode } from "react";
import styles from "../workspace.module.css";

export default function AdminPageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className={styles.pageHeader}>
      <h1>{title}</h1>
      {children && <div className={styles.pageActions}>{children}</div>}
    </header>
  );
}
