import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";

export function menuPages(items) {
  return (items ?? []).filter(item => !item.disabled)
    .flatMap(item => item.children?.length ? menuPages(item.children) : item.path ? [item] : []);
}

export function quickActions(menus) {
  const paths = menuPages(menus).map(item => item.path);
  return [
    { label: "New sale", path: "/sales/new", requires: "/sales", key: "S" },
    { label: "Add purchase", path: "/purchases", create: true, key: "P" },
    { label: "Add expense", path: "/expenses", create: true, key: "E" },
    { label: "Check stock", path: "/inventory/overview", key: "I" },
    { label: "Add retailer", path: "/retailers/create", requires: "/retailers", key: "R" },
    { label: "Open inbox", path: "/notifications", key: "N" },
  ].filter(action => paths.includes(action.requires ?? action.path))
    .map(action => ({ ...action, detail: "Alt + Shift + " + action.key }));
}

export function useCreateAction(disabled, setOpen) {
  const location = useLocation();
  const navigate = useNavigate();
  const handled = useRef(null);
  useEffect(() => {
    if (disabled || location.state?.create !== location.pathname || handled.current === location.key) return;
    handled.current = location.key;
    navigate(location.pathname, { replace: true, state: null });
    setOpen(true);
  }, [disabled, location, navigate, setOpen]);
}
