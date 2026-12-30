"use client";

// React Bits SwipeToast-TS-TW · license in ../beta/ReactBits-LICENSE.md
// Lotus uses the registry fuse and focus/visibility lifecycle with horizontal Motion drag.
import { useReducedMotion } from "./beta-ui/useReducedMotion";
import React, {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { motion, useMotionValue, useTransform } from "motion/react";
import {X} from './lucide';

export type SwipeToastCloseReason =
  "timeout" | "swipe" | "action" | "close" | "escape" | "programmatic";
export type SwipeToastFuse = "bottom" | "top" | "none";
export type SwipeToastPhase = "open" | "closing" | "gone";

export interface SwipeToastProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actionLabel?: ReactNode;
  onAction?: () => void;
  open?: boolean;
  onClose?: (reason: SwipeToastCloseReason) => void;
  background?: string;
  color?: string;
  fuseColor?: string;
  width?: number;
  radius?: number;
  slideMs?: number;
  settleBounce?: number;
  swipeDistance?: number;
  duration?: number;
  fuse?: SwipeToastFuse;
  pauseOnHover?: boolean;
  closeButton?: boolean;
  inline?: boolean;
  dismissible?: boolean;
  className?: string;
}

const BURN = [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }];
const spring = {
  type: "spring",
  stiffness: 460,
  damping: 34,
  mass: 0.85,
} as const;

const SwipeToast: React.FC<SwipeToastProps> = ({
  title,
  description = "",
  icon,
  actionLabel = "",
  onAction,
  open = true,
  onClose,
  background = "#1c1c1e",
  color = "#fafafa",
  fuseColor = "#f5a524",
  width = 356,
  radius = 12,
  slideMs = 260,
  settleBounce = 0.2,
  swipeDistance = 40,
  duration = 4000,
  fuse = "bottom",
  pauseOnHover = true,
  closeButton = false,
  inline = true,
  dismissible = true,
  className = "",
}) => {
  const reduce = useReducedMotion();
  const [phase, setPhase] = useState<SwipeToastPhase>("open");
  const fuseRef = useRef<HTMLElement>(null);
  const anim = useRef<Animation | null>(null);
  const flags = useRef({
    hover: false,
    interacting: false,
    focus: false,
    hidden: false,
  });
  const latest = useRef({ onClose, onAction });
  latest.current = { onClose, onAction };
  const reason = useRef<SwipeToastCloseReason | null>(null);
  const direction = useRef(1);
  const x = useMotionValue(0);
  const opacity = useTransform(x, [-230, 0, 230], [0.22, 1, 0.22]);

  const syncFuse = () => {
    const a = anim.current;
    if (!a) return;
    const f = flags.current;
    if (f.hover || f.interacting || f.focus || f.hidden) a.pause();
    else if (a.playState === "paused") a.play();
  };
  const close = (why: SwipeToastCloseReason) => {
    if (reason.current) return;
    reason.current = why;
    anim.current?.pause();
    if (reduce || why === "escape" || why === "close") {
      latest.current.onClose?.(why);
    } else setPhase("closing");
  };
  useEffect(() => {
    if (!open) close("programmatic");
  }, [open]);
  useEffect(() => {
    if (phase !== "open" || duration <= 0 || !fuseRef.current) return undefined;
    anim.current?.cancel();
    const a = fuseRef.current.animate(BURN, {
      duration,
      easing: "linear",
      fill: "forwards",
    });
    a.onfinish = () => close("timeout");
    flags.current.hidden = document.hidden;
    anim.current = a;
    syncFuse();
    return () => {
      a.onfinish = null;
      a.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, duration]);
  useEffect(() => {
    if (!pauseOnHover) {
      flags.current.hover = false;
      syncFuse();
    }
  }, [pauseOnHover]);
  useEffect(() => {
    const onVisibility = () => {
      flags.current.hidden = document.hidden;
      syncFuse();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);

      anim.current?.cancel();
    };
  }, []);

  return (
    <motion.div
      className={`pointer-events-auto ${className}`}
      data-phase={phase}
      initial={reduce ? false : { opacity: 0, y: -14, scale: 0.96 }}
      animate={
        phase === "closing"
          ? {
              opacity: 0,
              x: direction.current * (width + 48),
              y: 0,
              scale: 0.98,
            }
          : { opacity: 1, x: 0, y: 0, scale: 1 }
      }
      transition={
        reduce
          ? { duration: 0 }
          : phase === "closing"
            ? { type: "spring", duration: slideMs / 1000, bounce: settleBounce }
            : spring
      }
      onAnimationComplete={() => {
        if (phase === "closing" && reason.current)
          latest.current.onClose?.(reason.current);
      }}
      style={
        {
          width: inline ? "100%" : width,
          maxWidth: "100%",
          "--st-fuse": fuseColor,
          "--st-radius": radius + "px",
          "--st-bg": background,
          "--st-ink": color,
        } as CSSProperties
      }
    >
      <motion.div
        className="toast-sheet relative flex items-center gap-3 overflow-hidden px-4 py-3"
        style={{
          x,
          opacity,
          touchAction: "pan-y",
          borderRadius: radius,
          background,
          color,
        }}
        drag={dismissible ? "x" : false}
        dragMomentum={false}
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.86}
        dragTransition={{ bounceStiffness: 520, bounceDamping: 36 }}
        onDragStart={() => {
          flags.current.interacting = true;
          syncFuse();
        }}
        onDragEnd={(event, info) => {
          flags.current.interacting = false;
          const distance = Math.abs(info.offset.x);
          if (
            event.type !== "pointercancel" &&
            (distance > swipeDistance ||
              (distance > 24 && Math.abs(info.velocity.x) > 650))
          ) {
            direction.current = Math.sign(info.offset.x);
            close("swipe");
          } else syncFuse();
        }}
        onPointerCancel={() => {
          flags.current.interacting = false;
          syncFuse();
        }}
        onPointerEnter={(e) => {
          if (pauseOnHover && e.pointerType === "mouse") {
            flags.current.hover = true;
            syncFuse();
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") {
            flags.current.hover = false;
            syncFuse();
          }
        }}
        onFocus={() => {
          flags.current.focus = true;
          syncFuse();
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            flags.current.focus = false;
            syncFuse();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && dismissible) {
            e.stopPropagation();
            close("escape");
          }
        }}
      >
        {icon ? (
          <span
            className="inline-grid size-9 place-items-center flex-none rounded-[max(4px,calc(var(--st-radius)-4px))] bg-[color-mix(in_srgb,var(--st-fuse)_12%,transparent)] [color:color-mix(in_srgb,var(--st-fuse)_68%,var(--st-ink))] [&_svg]:size-5"
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-auto flex-col gap-px [overflow-wrap:anywhere]">
          <span className="leading-normal font-semibold tracking-[-0.012em]">
            {title}
          </span>
          {description ? (
            <span className="leading-[1.4] font-normal [color:color-mix(in_srgb,var(--st-ink)_66%,transparent)]">
              {description}
            </span>
          ) : null}
        </span>
        {actionLabel ? (
          <button
            type="button"
            className="h-[30px] flex-none cursor-pointer touch-manipulation rounded-lg border-0 px-3 focus-visible:[outline:1px_solid_color-mix(in_srgb,var(--st-ink)_40%,transparent)] focus-visible:[outline-offset:3px] text-xs font-medium outline-none [-webkit-tap-highlight-color:transparent] [background:var(--st-ink)] [color:var(--st-bg)] [font-family:inherit] [transition:transform_160ms_cubic-bezier(0.23,1,0.32,1),opacity_160ms_ease] active:[transform:scale(0.94)] motion-reduce:active:[transform:none] [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-[0.88]"
            onClick={() => {
              latest.current.onAction?.();
              close("action");
            }}
          >
            {actionLabel}
          </button>
        ) : null}
        {closeButton ? (
          <button
            type="button"
            className="relative grid size-[30px] focus-visible:[outline:1px_solid_color-mix(in_srgb,var(--st-ink)_40%,transparent)] focus-visible:[outline-offset:3px] flex-none cursor-pointer touch-manipulation place-items-center rounded-lg border-0 bg-transparent text-inherit outline-none [-webkit-tap-highlight-color:transparent] [font-family:inherit] [transition:transform_160ms_cubic-bezier(0.23,1,0.32,1),background-color_160ms_ease] before:absolute before:-inset-1 before:content-[''] active:[transform:scale(0.94)] motion-reduce:active:[transform:none] [@media(hover:hover)_and_(pointer:fine)]:hover:[background:color-mix(in_srgb,var(--st-ink)_10%,transparent)]"
            aria-label="Закрыть уведомление"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => close("close")}
          >
            <X size={14} strokeWidth={2.5} />
          </button>
        ) : null}
        <i
          ref={fuseRef}
          className="pointer-events-none absolute inset-x-0 h-0.5 origin-left"
          style={{
            background: fuseColor,
            top: fuse === "top" ? 0 : undefined,
            bottom: fuse === "bottom" ? 0 : undefined,
            opacity: fuse === "none" || reduce ? 0 : 0.85,
          }}
          aria-hidden="true"
        />
      </motion.div>
    </motion.div>
  );
};
export default SwipeToast;
