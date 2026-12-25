import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { accountMenu } from "./menu";

function findLabel(items, path) {
  for (const item of items) {
    if (item.path === path) return item.label;
    const child = item.children && findLabel(item.children, path);
    if (child) return child;
  }
}

export default function usePageActivity(menus) {
  const { pathname, key } = useLocation();
  const [activity, setActivity] = useState([]);
  useEffect(() => {
    if (!menus || pathname === "/account/activity") return;
    const name = findLabel(accountMenu, pathname) || findLabel(menus, pathname)
      || (pathname === "/notifications" && "Notifications")
      || (pathname === "/retailers/create" && "Create Retailer")
      || (pathname.startsWith("/retailers/") && "Retailer Details")
      || (pathname === "/subscriptions/history" && "Subscription History");
    if (!name) return;
    // Only count pages that stay mounted through a browser frame.
    const frame = requestAnimationFrame(() => {
      const entry = { name, time: Date.now(), key };
      setActivity(list => list[0]?.key === key ? list : [entry, ...list].slice(0, 50));
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, key, menus]);
  return activity;
}
