import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test } from "vitest";
import { fakeApi } from "../test/fakeApi";
import { admin, meta } from "../test/fixtures";
import { renderApp } from "../test/render";
import type { ReviewItem } from "./types";

const row = (id: number, sender: string, patch: Partial<ReviewItem>): ReviewItem => ({
  feedback_id: id,
  site_id: 7,
  site_name: "官方網站",
  sender,
  created_at: "2026-11-28T00:00:00Z",
  draft_state: null,
  run_state: null,
  outbound_state: null,
  fallback_reason: null,
  ...patch,
});

test("待人工處理 has failed sends and waiting drafts, and drops messages that were answered", async () => {
  fakeApi({
    "GET /meta": () => meta,
    "GET /auth/state": () => ({ user: admin, setup_required: false }),
    "GET /ai/review": () => ({
      items: [
        row(1, "寄送失敗", { draft_state: "approved", outbound_state: "failed" }),
        row(2, "等審核", { draft_state: "draft", run_state: "succeeded" }),
        row(3, "分析失敗但已人工回覆", { draft_state: "approved", run_state: "failed", outbound_state: "sent" }),
        row(4, "結果不明", { draft_state: "approved", outbound_state: "delivery_unknown" }),
      ],
    }),
  });
  renderApp("/review");
  expect(await screen.findByText("寄送失敗", { selector: "strong" })).toBeInTheDocument();
  expect(screen.getByText("等審核")).toBeInTheDocument();
  expect(screen.queryByText("分析失敗但已人工回覆")).not.toBeInTheDocument();
  expect(screen.queryByText("結果不明", { selector: "strong" })).not.toBeInTheDocument();
  expect(screen.getByRole("tab", { name: /待人工處理/ })).toHaveTextContent("2");
  await userEvent.click(screen.getByRole("tab", { name: /寄送結果不明/ }));
  expect(screen.getByText("結果不明", { selector: "strong" })).toBeInTheDocument();
});
