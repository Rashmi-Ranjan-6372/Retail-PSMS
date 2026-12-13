import { borders, colors, shadows } from "../../common/colors";
import { radius } from "../../common/spacing";

export const panel = {
  position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 2,
  width: "max(100%, min(26rem, 100vw - 6rem))",
  maxHeight: "min(65vh, 32rem)", overflowY: "auto", overscrollBehavior: "contain",
  background: colors.surface, color: colors.textPrimary, border: borders.light,
  borderRadius: radius.lg, boxShadow: shadows.dropdown, p: 2, fontSize: "sm",
};

export const heading = {
  px: 3, py: 2, color: colors.textSecondary, fontSize: "xs", fontWeight: 600,
};

export const option = {
  px: 3, py: 2, cursor: "pointer", borderRadius: radius.md,
  "&[aria-selected=true], &:hover": { background: colors.primaryBg },
};

export const action = {
  fontSize: "xs", fontWeight: 600, color: colors.textAccent, p: 2,
};
