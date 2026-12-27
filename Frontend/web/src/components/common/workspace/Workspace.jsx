import { useContext, useEffect, useState } from "react";
import { Box, Button, Flex, IconButton, Select, Stack, Text } from "@chakra-ui/react";
import { FiClock, FiFolder, FiHelpCircle, FiSliders, FiStar } from "react-icons/fi";
import { useLocation, useNavigate } from "react-router-dom";
import { useSidebar } from "../../../config/navigation/useSidebar";
import { accountMenu } from "../../../pages/shared/account/menu";
import AppModal from "../modal/AppModal";
import { menuPages, quickActions } from "./actions";
import { WorkspaceContext, usePreference } from "./preferences";
import Documents from "./Documents";

const tour = [
  ["Find your way", "Open a section in the sidebar to see its pages. Select the star beside My workspace to pin the current page."],
  ["Jump to an action", "Press Ctrl or ⌘ + K to search pages. Quick actions show operations available to your role."],
  ["Personalise a table", "Use Saved filters on report and record pages to name a view. Use Columns to move, hide or resize fields."],
  ["Keep your work handy", "Open My workspace for recent pages, appearance and local documents. On supported master forms, reopen Add in the same tab to recover a draft."],
];

export function WorkspaceSettings({ activity, children }) {
  const menus = useSidebar();
  const preference = usePreference("appearance", {});
  const [settings] = preference;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = settings.accent || "";
    root.dataset.density = settings.density || "";
    return () => {
      delete root.dataset.accent;
      delete root.dataset.density;
    };
  }, [settings.accent, settings.density]);
  return <WorkspaceContext.Provider value={{ preference, activity }}><Shortcuts menus={menus} />{children}</WorkspaceContext.Provider>;
}

function Shortcuts({ menus }) {
  const navigate = useNavigate();
  useEffect(() => {
    function shortcut(event) {
      if (!event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey || event.repeat ||
          event.target.closest?.("input, textarea, select, [contenteditable]") || document.querySelector('[aria-modal="true"]')) return;
      const action = quickActions(menus).find(item => event.code === "Key" + item.key);
      if (!action) return;
      event.preventDefault();
      navigate(action.path, { state: action.create ? { create: action.path } : null });
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [menus, navigate]);
  return null;
}

export default function Workspace({ menus, navigate }) {
  const { pathname } = useLocation();
  const { activity } = useContext(WorkspaceContext);
  const [pins, savePins, failed] = usePreference("pins", []);
  const [expanded, expand] = usePreference("expanded", false);
  const [panel, show] = useState("");
  const [step, setStep] = useState(0);
  const pages = [...menuPages(menus), ...accountMenu];
  const current = pages.find(page => page.path === pathname);
  const pinned = pins.includes(pathname);
  const recent = [...new Set(activity.map(entry => entry.path))].filter(path => path !== pathname && pages.some(page => page.path === path)).slice(0, 5);
  function links(paths, Icon) {
    return paths.map(path => {
      const page = pages.find(item => item.path === path);
      return page && <Button key={path} size="sm" variant="ghost" justifyContent="start" leftIcon={<Icon />}
        onClick={() => navigate(path)}><Text noOfLines={1}>{page.label}</Text></Button>;
    });
  }
  return <Stack px={3} pb={2} spacing={1}>
    <Flex align="center">
      <Button flex={1} size="sm" variant="ghost" leftIcon={<FiSliders />} aria-expanded={expanded}
        onClick={() => expand(!expanded)}>My workspace</Button>
      {current && <IconButton size="sm" variant="ghost" aria-label={pinned ? "Unpin page" : "Pin page"}
        title={pinned ? "Unpin page" : "Pin page"} icon={<FiStar fill={pinned ? "currentColor" : "none"} />}
        color={pinned ? "orange.400" : undefined} onClick={() => savePins(pinned ? pins.filter(p => p !== pathname) : [...pins, pathname])} />}
    </Flex>
    {failed && <Text fontSize="xs">Pins could not be saved.</Text>}
    {links(pins, FiStar)}
    {expanded && <>
      <Text fontSize="xs" fontWeight="bold" px={3}>Recently visited</Text>
      {recent.length ? links(recent, FiClock) : <Text fontSize="xs" px={3}>No previous pages yet</Text>}
      <Button size="sm" leftIcon={<FiFolder />} onClick={() => show("Document centre")}>Document centre</Button>
      <Button size="sm" leftIcon={<FiSliders />} onClick={() => show("Appearance")}>Appearance</Button>
      <Button size="sm" leftIcon={<FiHelpCircle />} onClick={() => { setStep(0); show("Product tour"); }}>Product tour</Button>
    </>}
    {panel && <AppModal isOpen title={panel} onClose={() => show("")}>
      {panel === "Document centre" ? <Documents /> : panel === "Appearance" ? <Appearance /> :
        <Stack spacing={4}>
          <Text fontSize="xs">Step {step + 1} of {tour.length}</Text>
          <Text fontSize="lg" fontWeight="bold">{tour[step][0]}</Text>
          <Text>{tour[step][1]}</Text>
          {step === 1 && quickActions(menus).map(item => <Box key={item.key}>{item.label} · {item.detail}</Box>)}
          <Flex justify="space-between">
            <Button isDisabled={!step} onClick={() => setStep(step - 1)}>Back</Button>
            <Button colorScheme="teal" onClick={() => step === tour.length - 1 ? show("") : setStep(step + 1)}>
              {step === tour.length - 1 ? "Finish" : "Next"}
            </Button>
          </Flex>
        </Stack>}
    </AppModal>}
  </Stack>;
}

function Appearance() {
  const { preference } = useContext(WorkspaceContext);
  const [settings, save, failed] = preference;
  return <Stack spacing={4}>
    <label>Accent colour
      <Select value={settings.accent || ""} onChange={e => save({ ...settings, accent: e.target.value })}>
        <option value="">Teal</option><option value="blue">Blue</option><option value="purple">Purple</option>
      </Select>
    </label>
    <label>Interface density
      <Select value={settings.density || ""} onChange={e => save({ ...settings, density: e.target.value })}>
        <option value="">Comfortable</option><option value="compact">Compact</option>
      </Select>
    </label>
    {failed && <Text>Settings could not be saved in this browser.</Text>}
  </Stack>;
}
