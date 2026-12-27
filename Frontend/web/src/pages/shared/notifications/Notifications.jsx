import PageNavigation from "../../../components/common/layout/PageNavigation";
import { useLocation, useOutletContext } from "react-router-dom";
import NotificationList from "../../../components/common/layout/NotificationList";

export default function Notifications() {
  const { notifications } = useOutletContext();
  const { pathname } = useLocation();
  return (
    <>
      <PageNavigation fallback={pathname === "/notifications/snoozed" ? "/notifications" : "/dashboard"} />
      <NotificationList notifications={notifications} />
    </>
  );
}
