import { createPortal } from "react-dom";
import SwipeToast from "./SwipeToast";
import type { ToastMessage } from "../types";
import { CheckIcon } from "./icons";

export interface ToastItem extends ToastMessage {
  id: number;
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  const dialog =
    toasts.length && typeof document !== "undefined"
      ? document.querySelector("dialog[open]")
      : null;
  const stack = (
    <div
      aria-live="polite"
      className="app-toast pointer-events-none fixed right-6 top-5 z-[100] flex w-[360px] max-w-[90vw] flex-col gap-2"
    >
      {toasts.map((toast) => (
        <SwipeToast
          key={toast.id}
          onClose={() => onDismiss(toast.id)}
          title={toast.text}
          duration={5500}
          swipeDistance={82}
          closeButton
          inline
          radius={18}
          background="var(--toast-surface,rgb(var(--c-panel)/.85))"
          color="rgb(var(--c-white))"
          fuseColor={
            toast.type === "error"
              ? "var(--toast-error,#fa8585)"
              : "rgb(var(--c-accent))"
          }
          icon={
            toast.type === "error" ? (
              <b className="text-base">!</b>
            ) : toast.type === "success" ? (
              <CheckIcon size={18} />
            ) : (
              <b>i</b>
            )
          }
        />
      ))}
    </div>
  );
  return dialog ? createPortal(stack, dialog) : stack;
}
