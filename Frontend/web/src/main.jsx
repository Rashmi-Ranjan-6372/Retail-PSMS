import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";
import "./styles/common/interactions.css";
import TimedToast from "./components/common/alerts/TimedToast";

import { ChakraProvider, ColorModeScript } from "@chakra-ui/react";
import theme from "./styles/theme";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ChakraProvider
      theme={theme}
      toastOptions={{ defaultOptions: { toastComponent: TimedToast, position: "top-right", isClosable: true } }}
    >
      <ColorModeScript initialColorMode={theme.config.initialColorMode} />
      <App />
    </ChakraProvider>
  </React.StrictMode>
);
