import { Button, Flex } from "@chakra-ui/react";
import { ArrowBackIcon } from "@chakra-ui/icons";
import { useLocation, useNavigate } from "react-router-dom";
import Breadcrumb from "../navigation/Breadcrumb";
import { pageNavigation, pageNavigationButton } from "../../../styles/components/layout";

const getFallbackPath = (pathname) => {
  if (pathname.startsWith("/retailers/") && pathname !== "/retailers/statistics") return "/retailers";
  if (pathname === "/retailers/statistics") return "/retailers";
  if (pathname === "/retailers") return "/dashboard";
  if (pathname === "/subscriptions/retailers") return "/dashboard";
  if (pathname.startsWith("/subscriptions/")) return "/subscriptions/retailers";
  if (pathname === "/backups/restore") return "/backups/history";
  if (pathname === "/backups/history") return "/backups/operations";
  if (pathname.startsWith("/backups/")) return "/backups/history";
  return "/dashboard";
};

const PageNavigation = ({ fallback }) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const goBack = () => {
    const historyIndex = window.history.state?.idx;
    if (typeof historyIndex === "number" && historyIndex > 0) navigate(-1);
    else navigate(fallback || getFallbackPath(pathname), { replace: true });
  };

  return (
    <Flex sx={pageNavigation}>
      <Breadcrumb mb={0} />
      <Button sx={pageNavigationButton} variant="ghost" leftIcon={<ArrowBackIcon />} onClick={goBack}>
        Back
      </Button>
    </Flex>
  );
};

export default PageNavigation;
