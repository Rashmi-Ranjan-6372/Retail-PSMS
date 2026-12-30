
import { keyframes } from "@emotion/react";

export const floatBlob = keyframes`
  0% {
    transform: translate(0, 0) scale(1);
  }

  50% {
    transform: translate(45px, 35px) scale(1.08);
  }

  100% {
    transform: translate(0, 0) scale(1);
  }
`;

export const floatIcon = keyframes`
  0% {
    transform: translate(0, 0) rotate(0deg) scale(1);
  }

  20% {
    transform: translate(12px, -22px) rotate(7deg) scale(1.08);
  }

  40% {
    transform: translate(-8px, -35px) rotate(-5deg) scale(1.04);
  }

  60% {
    transform: translate(-15px, -10px) rotate(6deg) scale(0.96);
  }

  80% {
    transform: translate(10px, 15px) rotate(-7deg) scale(1.06);
  }

  100% {
    transform: translate(0, 0) rotate(0deg) scale(1);
  }
`;

export const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

export const slideUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(20px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

export const slideDown = keyframes`
  from {
    opacity: 0;
    transform: translateY(-20px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

export const slideLeft = keyframes`
  from {
    opacity: 0;
    transform: translateX(20px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

export const slideRight = keyframes`
  from {
    opacity: 0;
    transform: translateX(-20px);
  }

  to {
    opacity: 1;
    transform: translateX(0);
  }
`;

export const scaleIn = keyframes`
  from {
    opacity: 0;
    transform: scale(.9);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
`;

export const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

export const pulse = keyframes`
  0% { transform: scale(1); }
  50% { transform: scale(1.05); }
  100% { transform: scale(1); }
`;

export const bounce = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
`;

export const shake = keyframes`
  0%, 100% { transform: translateX(0); }
  20% { transform: translateX(-6px); }
  40% { transform: translateX(6px); }
  60% { transform: translateX(-4px); }
  80% { transform: translateX(4px); }
`;

export const logoFloat = keyframes`
  0% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
  100% { transform: translateY(0); }
`;

export default {
  floatBlob,
  floatIcon,
  fadeIn,
  slideUp,
  slideDown,
  slideLeft,
  slideRight,
  scaleIn,
  spin,
  pulse,
  bounce,
  shake,
  logoFloat,
};

export function ringBell(button) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const bell = button?.querySelector("svg");
  bell?.getAnimations?.().find(animation => animation.id === "ring-bell")?.cancel();
  bell?.animate?.(
    [0, -24, 24, -18, 14, -9, 5, 0].map(angle => ({
      transform: `rotate(${angle}deg)`,
      transformOrigin: "50% 12%",
      easing: "ease-in-out",
    })),
    { id: "ring-bell", duration: 840 },
  );
}

export function pulseBadge(badge) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  badge?.animate?.({ scale: [1, 1.3, 1] }, { duration: 360 });
}

export function highlightRow(row) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const highlight = { backgroundColor: "var(--app-primary-bg)", boxShadow: "inset 4px 0 #0d9488" };
  return row.animate?.([highlight, highlight, reduced ? highlight : {}], { duration: 1400 });
}
