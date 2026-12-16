import { useCallback, useRef, useState } from "react";

const closed = { phase: "closed", action: null, retailer: null };

// =====================================================
// ONLY ONE RETAILER DIALOG CAN BE OPEN AT A TIME
// =====================================================
export function transitionModal(state, event) {
  switch (state.phase) {
    case "closed": {
      if (event.type !== "open") return state;
      const { action, retailer = null } = event;
      const needsRetailer = ["edit", "deactivate", "reactivate"].includes(action);
      if (needsRetailer ? !retailer : !["create", "import"].includes(action)) return state;
      return { phase: "ready", action, retailer };
    }
    case "ready":
    case "error":
      if (event.type === "cancel") return closed;
      if (event.type === "submit") return { ...state, phase: "saving" };
      return state;

    // =====================================================
    // WAIT FOR THE RESULT BEFORE ALLOWING RETRY OR CLOSE
    // =====================================================
    case "saving":
      if (event.type === "success") return closed;
      if (event.type === "failure") return { ...state, phase: "error" };
      return state;
    default:
      return state;
  }
}

export default function useRetailerModal(showCreate) {
  const [state, setState] = useState(() =>
    showCreate ? transitionModal(closed, { type: "open", action: "create" }) : closed,
  );
  const current = useRef(state);

  // =====================================================
  // BLOCK A SECOND SUBMIT EVEN BEFORE REACT RENDERS AGAIN
  // =====================================================
  const send = useCallback((type, action, retailer) => {
    const next = transitionModal(current.current, { type, action, retailer });
    if (next === current.current) return false;
    current.current = next;
    setState(next);
    return true;
  }, []);

  return {
    ...state,
    saving: state.phase === "saving",
    open: useCallback((action, retailer) => send("open", action, retailer), [send]),
    cancel: () => send("cancel"),
    submit: () => send("submit"),
    success: () => send("success"),
    failure: () => send("failure"),
  };
}
