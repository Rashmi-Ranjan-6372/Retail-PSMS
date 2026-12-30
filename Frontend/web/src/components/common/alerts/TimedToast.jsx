import { Toast } from "@chakra-ui/react";

export default function TimedToast({ duration = 5000, ...props }) {
  return (
    <div style={{ position: "relative", borderRadius: "6px", overflow: "hidden" }}>
      <Toast {...props} />
      {duration > 0 && (
        <span key={duration} className="psms-toast" aria-hidden="true"
          style={{ "--duration": duration + "ms" }} />
      )}
    </div>
  );
}
