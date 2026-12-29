import { useLayoutEffect, useState } from "react";
import { ModalContent } from "@chakra-ui/react";
import { modalContent } from "../../../styles/components/modal";

// A mobile keyboard can cover part of the layout viewport without resizing it.
export default function ResponsiveModalContent({ gutter = modalContent["--modal-gutter"], ...props }) {
  const [viewport, setViewport] = useState({});

  useLayoutEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    function measure() {
      // Leave pinch zoom under the user's control.
      setViewport(view.scale === 1 && view.height < window.innerHeight - 1 ? {
        "--dialog-height": view.height + "px",
        top: view.offsetTop + "px",
      } : {});
    }
    measure();
    view.addEventListener("resize", measure);
    view.addEventListener("scroll", measure);
    return () => {
      view.removeEventListener("resize", measure);
      view.removeEventListener("scroll", measure);
    };
  }, []);

  return <ModalContent {...props} containerProps={{
    style: viewport,
    sx: { height: "min(100dvh, var(--dialog-height, 100dvh))" },
  }}
    sx={{ ...modalContent, "--modal-gutter": gutter }} />;
}
