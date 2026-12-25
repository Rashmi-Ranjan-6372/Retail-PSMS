import test from "node:test";
import assert from "node:assert/strict";
import { resolveMenu } from "./menu.js";

test("menu order and labels come from the API, icons and routes stay local", () => {
  const home = { id: "home", path: "/home", label: "Home", icon: "house" };
  const group = { id: "group", label: "Group", children: [home] };
  const menu = resolveMenu([
    { ...group, children: [{ ...home, label: "Start", icon: "unknown" }] },
    { ...home, path: "/admin" },
    { ...home, id: "unknown" },
    { ...home, disabled: true },
  ], [home, group]);
  assert.deepEqual(menu.map(item => item.id), ["group", "home"]);
  assert.equal(menu[0].children[0].icon, "house");
  assert.equal(menu[0].children[0].label, "Start");
  assert.equal(menu[1].disabled, true);
  assert.deepEqual(resolveMenu([], [home]), []);
});
