import { notificationPages } from "../notifications/pages";
import { useEffect, useState } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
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
  const navigation = useNavigationType();
  const [activity, setActivity] = useState([]);
  useEffect(() => {
    if (pathname === "/account/activity") return;
    const folder = findLabel(notificationPages, pathname);
    if (!menus && !folder) return;
    const name = (folder && `Notifications · ${folder}`)
      || findLabel(accountMenu, pathname) || findLabel(menus || [], pathname)
      || (pathname === "/retailers/create" && "Create Retailer")
      || (pathname.startsWith("/retailers/") && "Retailer Details")
      || (pathname === "/subscriptions/history" && "Subscription History");
    if (!name) return;
    const frame = requestAnimationFrame(() => {
      const entry = { name, time: Date.now(), key, path: pathname };
      setActivity(list => {
        if (list[0]?.key === key) return list;
        // Clearing quick-action state replaces the URL without a new visit.
        if (navigation === "REPLACE" && list[0]?.path === pathname) return list;
        return [entry, ...list].slice(0, 50);
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [pathname, key, menus, navigation]);
  return activity;
}
