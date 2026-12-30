import { extendTheme } from "@chakra-ui/react";
import { colors, shadows } from "./common/colors";
import { fontFamily } from "./common/typography";
import { breakpoints } from "./common/spacing";

// Chakra defaults use the same tokens as the shared component styles.
const theme = extendTheme({
  breakpoints,
  config: {
    initialColorMode: "light",
    useSystemColorMode: false,
  },
  colors: {
    brand: {
      50: colors.primaryBg,
      100: "#BDF3EA",
      200: "#8FE5D8",
      300: "#5ED5C4",
      400: colors.primaryLight,
      500: colors.primary,
      600: "#0D6861",
      700: colors.primaryDark,
      800: "#134E4A",
      900: "#0F3D3A",
    },
    success: colors.success,
    danger: colors.danger,
    warning: colors.warning,
    info: colors.info,
  },
  fonts: {
    body: fontFamily,
    heading: fontFamily,
  },
  styles: {
    global: {
      "html, body, #root": {
        minHeight: "100%",
      },
      body: {
        bg: colors.background,
        color: colors.textPrimary,
        fontSize: "14px",
        lineHeight: 1.5,
      },
      "*, *::before, *::after": {
        boxSizing: "border-box",
      },
      "::selection": {
        background: colors.primaryTransparent,
      },
    },
  },
  radii: {
    card: "16px",
  },
  shadows: {
    card: shadows.glassSoft,
    glass: shadows.glass,
  },
  components: {
    Modal: {
      defaultProps: {
        isCentered: true,
      },
    },
    Button: {
      baseStyle: {
        transitionProperty: "background-color, border-color, color, box-shadow, scale, transform",
        transitionDuration: "150ms",
      },
      defaultProps: {
        colorScheme: "brand",
      },
    },
  },
});

export default theme;
