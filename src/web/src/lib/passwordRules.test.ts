import { expect, test } from "vitest";
import { PASSWORD_HINT, passwordLengthOk } from "./passwordRules";

test("every password field shares the 8 to 200 character rule", () => {
  expect(PASSWORD_HINT).toBe("8 到 200 個字元。");
  expect(passwordLengthOk("a".repeat(7))).toBe(false);
  expect(passwordLengthOk("a".repeat(8))).toBe(true);
  expect(passwordLengthOk("密".repeat(200))).toBe(true);
  expect(passwordLengthOk("密".repeat(201))).toBe(false);
});

test("length is counted in characters like the server, not UTF-16 units", () => {
  // Each of these is one character but two UTF-16 code units.
  expect(passwordLengthOk("𝒜".repeat(200))).toBe(true);
  expect(passwordLengthOk("𝒜".repeat(201))).toBe(false);
  expect(passwordLengthOk("𝒜".repeat(7))).toBe(false);
});
