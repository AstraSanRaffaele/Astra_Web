"use client";

import type { ReactElement, ReactNode } from "react";
import { Dialog } from "radix-ui";
import { X } from "lucide-react";
import styles from "./side-panel.module.css";

type PanelProps = {
  title: string;
  description: string;
  trigger: ReactElement;
  children: ReactNode;
  footer?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  busy?: boolean;
};

export function SidePanel({ title, description, trigger, children, footer, open, onOpenChange, busy }: PanelProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.panel} aria-busy={busy}
          onOpenAutoFocus={event => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}>
          <header>
            <div>
              <Dialog.Title>{title}</Dialog.Title>
              <Dialog.Description>{description}</Dialog.Description>
            </div>
            <Dialog.Close disabled={busy} aria-label="Chiudi"><X size={18} /></Dialog.Close>
          </header>
          <div className={styles.body} tabIndex={0}>{children}</div>
          {footer && <footer>{footer}</footer>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
