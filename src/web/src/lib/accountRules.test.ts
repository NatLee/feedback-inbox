import { expect, test } from "vitest";
import { displayNameOk, usernameOk } from "./accountRules";

test("usernames are 3 to 64 letters, digits, dots, underscores or dashes", () => {
  for (const good of ["amy", "amy.chen-01_x", "a".repeat(64)]) expect(usernameOk(good)).toBe(true);
  for (const bad of ["ab", "a".repeat(65), "有中文名字", "nat lee", "nat@x"]) expect(usernameOk(bad)).toBe(false);
});

test("display names count characters, up to 100", () => {
  expect(displayNameOk("𝒜".repeat(100))).toBe(true);
  expect(displayNameOk("名".repeat(101))).toBe(false);
});
