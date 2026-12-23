import { describe, expect, it } from "vitest";
import { canUserPerformTransition, draftSubmitStatus, getWorkflowProgress } from "./workflow";

describe("workflow state machine", () => {
  it("prevents creators from approving or rejecting Gate 1", () => {
    expect(
      canUserPerformTransition("creator", "idea_pending", "approved_for_production")
    ).toBe(false);
    expect(
      canUserPerformTransition("creator", "idea_pending", "idea_rejected")
    ).toBe(false);
  });

  it("allows admins to approve or reject Gate 1", () => {
    expect(
      canUserPerformTransition("admin", "idea_pending", "approved_for_production")
    ).toBe(true);
    expect(
      canUserPerformTransition("admin", "idea_pending", "idea_rejected")
    ).toBe(true);
  });

  it("allows creators to work on approved ideas and submit draft links", () => {
    expect(
      canUserPerformTransition("creator", "approved_for_production", "in_production")
    ).toBe(true);
    expect(
      canUserPerformTransition("creator", "in_production", "draft_review")
    ).toBe(true);
    expect(
      canUserPerformTransition("creator", "changes_requested", "changes_done")
    ).toBe(true);
  });

  it("prevents creators from approving Gate 2 or requesting changes", () => {
    expect(
      canUserPerformTransition("creator", "draft_review", "approved_to_post")
    ).toBe(false);
    expect(
      canUserPerformTransition("creator", "draft_review", "changes_requested")
    ).toBe(false);
  });

  it("allows admins to approve Gate 2 or request changes", () => {
    expect(
      canUserPerformTransition("admin", "draft_review", "approved_to_post")
    ).toBe(true);
    expect(
      canUserPerformTransition("admin", "draft_review", "changes_requested")
    ).toBe(true);
  });

  it("allows creators to mark approved videos as posted", () => {
    expect(
      canUserPerformTransition("creator", "approved_to_post", "posted")
    ).toBe(true);
  });

  it("hides progress bar before idea approval and shows checkpoints from approved till posted", () => {
    expect(getWorkflowProgress("idea_pending")).toBeNull();
    expect(getWorkflowProgress("idea_rejected")).toBeNull();

    const approved = getWorkflowProgress("approved_for_production");
    expect(approved?.currentIndex).toBe(0);
    expect(approved?.percent).toBe(0);
    expect(approved?.checkpoints).toHaveLength(5);
    expect(approved?.checkpoints[0].label).toBe("Approved idea");
    expect(approved?.checkpoints[4].label).toBe("Posted");

    const creating = getWorkflowProgress("in_production");
    expect(creating?.currentIndex).toBe(1);
    expect(creating?.percent).toBe(25);

    const review = getWorkflowProgress("draft_review");
    expect(review?.currentIndex).toBe(2);
    expect(review?.percent).toBe(50);
    expect(review?.isRework).toBe(false);

    const rework = getWorkflowProgress("changes_requested");
    expect(rework?.currentIndex).toBe(2);
    expect(rework?.isRework).toBe(true);
    expect(rework?.checkpoints[2].label).toBe("Changes requested");

    const ready = getWorkflowProgress("approved_to_post");
    expect(ready?.currentIndex).toBe(3);
    expect(ready?.percent).toBe(75);

    const posted = getWorkflowProgress("posted");
    expect(posted?.currentIndex).toBe(4);
    expect(posted?.percent).toBe(100);
    expect(posted?.isComplete).toBe(true);
  });

  it("limits approvers to review decisions", () => {
    expect(
      canUserPerformTransition("approver", "idea_pending", "approved_for_production")
    ).toBe(true);
    expect(
      canUserPerformTransition("approver", "changes_done", "approved_to_post")
    ).toBe(true);
    expect(
      canUserPerformTransition("approver", "in_production", "draft_review")
    ).toBe(false);
    expect(
      canUserPerformTransition("approver", "approved_to_post", "posted")
    ).toBe(false);
  });

  it("routes a revised draft to changes done", () => {
    expect(draftSubmitStatus("in_production")).toBe("draft_review");
    expect(draftSubmitStatus("changes_requested")).toBe("changes_done");
    expect(draftSubmitStatus("changes_done")).toBe("changes_done");
  });
});
