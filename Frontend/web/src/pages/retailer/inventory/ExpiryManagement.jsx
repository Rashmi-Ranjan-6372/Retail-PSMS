import { Box, Icon, Tab, TabList, TabPanel, TabPanels, Tabs } from "@chakra-ui/react";
import { useSearchParams } from "react-router-dom";
import { PageHeader, PageNavigation } from "../../../components/common";
import { FaRegClock, FaCalendarTimes, FaBoxOpen, FaHistory } from "react-icons/fa";
import { expiryPanel, expiryTabs } from "../../../styles/components/layout/expiryManagement";
import ExpiredStock from "./ExpiredStock";

const tabs = [
  { key: "near", icon: FaRegClock, label: "Near Expiry", section: "30" },
  { key: "expired", icon: FaCalendarTimes, label: "Expired Stock", section: "expired" },
  { key: "damage", icon: FaBoxOpen, label: "Damaged Stock" },
  { key: "history", icon: FaHistory, label: "Loss History", section: "history" },
];

export default function ExpiryManagement({ title, children }) {
  const [params, setParams] = useSearchParams();
  const active = tabs.findIndex(tab => tab.key === params.get("tab"));

  return (
    <Box minW={0}>
      <PageNavigation fallback="/inventory/overview" />
      <PageHeader title={title} subtitle="Monitor expiry dates, record returns and damage, and review losses." />
      <Tabs variant="unstyled" isLazy lazyBehavior="unmount" colorScheme="teal" index={Math.max(0, active)}
        onChange={index => setParams({ tab: tabs[index].key }, { replace: true })}>
        <TabList sx={expiryTabs}>
          {tabs.map(tab => <Tab key={tab.key}><Icon as={tab.icon} aria-hidden />{tab.label}</Tab>)}
        </TabList>
        <TabPanels>
          {tabs.map(tab => (
            <TabPanel key={tab.key} sx={expiryPanel}>
              {tab.section ? <ExpiredStock section={tab.section} /> : children}
            </TabPanel>
          ))}
        </TabPanels>
      </Tabs>
    </Box>
  );
}
