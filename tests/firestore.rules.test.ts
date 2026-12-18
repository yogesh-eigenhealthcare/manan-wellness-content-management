import fs from "node:fs";
import path from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, setDoc, updateDoc, serverTimestamp, writeBatch } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let testEnv: RulesTestEnvironment;

const PROJECT_ID = "manan-content-management";

function baseContentItem(createdByUid: string) {
  return {
    serialNo: 1,
    format: "reel",
    title: "5 4 3 2 1 Grounding Technique",
    topicType: "Anxiety",
    effortLevel: "low",
    status: "idea_pending",
    referenceUrl: "https://www.instagram.com/reel/DXwOOyhTirX/",
    referenceBackupUrl: "",
    referenceNotes: "Soft piano BGM",
    adaptationIdea: "Dr. Pragati explaining in Hindi",
    callToAction: "Save this for anxious days",
    scriptUrl: "",
    scriptText: "",
    hashtags: ["#MananWellness", "#AnxietyRelief"],
    assignedTo: ["pragati mam"],
    targetPostDate: null,
    latestDraftUrl: null,
    latestDraftVersion: 0,
    publishedUrl: null,
    gate1ReviewedBy: null,
    gate1ReviewedAt: null,
    gate1Feedback: null,
    gate2ReviewedBy: null,
    gate2ReviewedAt: null,
    gate2Feedback: null,
    createdByUid,
    createdByName: "Team Member",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

describe("firestore.rules two-gate approval security", () => {
  beforeAll(async () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), "firestore.rules"),
      "utf8"
    );
    testEnv = await initializeTestEnvironment({
      projectId: PROJECT_ID,
      firestore: { rules, host: "127.0.0.1", port: 8080 },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users", "manager-1"), {
        uid: "manager-1",
        email: "manager@manan.com",
        displayName: "Marketing Manager",
        photoURL: "",
        role: "manager",
        teamTag: "Marketing Manager",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, "users", "member-1"), {
        uid: "member-1",
        email: "member@manan.com",
        displayName: "Animation Team",
        photoURL: "",
        role: "member",
        teamTag: "Animation Team",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  it("blocks unauthenticated writes and self-escalation to manager", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(
      setDoc(doc(anonDb, "contentItems", "item-1"), baseContentItem("anon"))
    );

    const memberDb = testEnv
      .authenticatedContext("member-1", { email: "member@manan.com" })
      .firestore();
    await assertFails(
      updateDoc(doc(memberDb, "users", "member-1"), {
        role: "manager",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("enforces manager-only Gate 1 and Gate 2 approvals while letting members submit ideas and drafts", async () => {
    const memberDb = testEnv
      .authenticatedContext("member-1", { email: "member@manan.com" })
      .firestore();
    const managerDb = testEnv
      .authenticatedContext("manager-1", { email: "manager@manan.com" })
      .firestore();

    // 1. Member submits idea (reel and long_form both permitted)
    await assertSucceeds(
      setDoc(doc(memberDb, "contentItems", "reel-1"), baseContentItem("member-1"))
    );
    await assertSucceeds(
      setDoc(doc(memberDb, "contentItems", "long-1"), {
        ...baseContentItem("member-1"),
        format: "long_form",
      })
    );

    // 2. Member CANNOT approve Gate 1
    await assertFails(
      updateDoc(doc(memberDb, "contentItems", "reel-1"), {
        status: "approved_for_production",
        updatedAt: serverTimestamp(),
      })
    );

    // 3. Manager approves Gate 1
    await assertSucceeds(
      updateDoc(doc(managerDb, "contentItems", "reel-1"), {
        status: "approved_for_production",
        gate1ReviewedBy: "Marketing Manager",
        gate1ReviewedAt: serverTimestamp(),
        gate1Feedback: "Go ahead",
        updatedAt: serverTimestamp(),
      })
    );

    // 4. Member starts production & submits draft link v1
    await assertSucceeds(
      updateDoc(doc(memberDb, "contentItems", "reel-1"), {
        status: "in_production",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(memberDb, "contentItems", "reel-1"), {
        status: "draft_review",
        latestDraftUrl: "https://drive.google.com/file/d/abc123/view",
        latestDraftVersion: 1,
        updatedAt: serverTimestamp(),
      })
    );

    // 5. Member CANNOT approve Gate 2
    await assertFails(
      updateDoc(doc(memberDb, "contentItems", "reel-1"), {
        status: "approved_to_post",
        updatedAt: serverTimestamp(),
      })
    );

    // 6. Manager approves Gate 2
    await assertSucceeds(
      updateDoc(doc(managerDb, "contentItems", "reel-1"), {
        status: "approved_to_post",
        gate2ReviewedBy: "Marketing Manager",
        gate2ReviewedAt: serverTimestamp(),
        gate2Feedback: "Ready to post!",
        updatedAt: serverTimestamp(),
      })
    );

    // 7. Member marks Posted with live URL
    await assertSucceeds(
      updateDoc(doc(memberDb, "contentItems", "reel-1"), {
        status: "posted",
        publishedUrl: "https://www.instagram.com/reel/LIVE123/",
        updatedAt: serverTimestamp(),
      })
    );

    // 8. Member can submit an uploaded PDF/image draft atomically via writeBatch,
    //    and re-upload while in draft_review
    await assertSucceeds(
      updateDoc(doc(managerDb, "contentItems", "long-1"), {
        status: "approved_for_production",
        gate1ReviewedBy: "Marketing Manager",
        gate1ReviewedAt: serverTimestamp(),
        gate1Feedback: "Approved",
        updatedAt: serverTimestamp(),
      })
    );

    const fileBatch = writeBatch(memberDb);
    fileBatch.update(doc(memberDb, "contentItems", "long-1"), {
      status: "draft_review",
      latestDraftUrl: null,
      latestDraftKind: "image",
      latestDraftName: "recreated-frame.png",
      latestDraftVersion: 1,
      updatedAt: serverTimestamp(),
    });
    fileBatch.set(doc(memberDb, "contentItems", "long-1", "drafts", "draft-1"), {
      version: 1,
      draftKind: "image",
      videoUrl: "",
      fileDataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      fileName: "recreated-frame.png",
      mimeType: "image/png",
      notes: "First cut image",
      submittedByUid: "member-1",
      submittedByName: "Animation Team",
      submittedAt: serverTimestamp(),
    });
    fileBatch.set(doc(memberDb, "contentItems", "long-1", "comments", "comment-1"), {
      authorUid: "member-1",
      authorName: "Animation Team",
      authorRole: "member",
      actionType: "draft_submit",
      draftVersion: 1,
      timestampLabel: null,
      body: "Uploaded IMAGE (recreated-frame.png) draft v1 for manager review.",
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(fileBatch.commit());

    // Member re-uploads PDF v2 while still in draft_review
    const reuploadBatch = writeBatch(memberDb);
    reuploadBatch.update(doc(memberDb, "contentItems", "long-1"), {
      status: "draft_review",
      latestDraftUrl: null,
      latestDraftKind: "pdf",
      latestDraftName: "storyboard-v2.pdf",
      latestDraftVersion: 2,
      updatedByUid: "member-1",
      updatedByName: "Animation Team",
      updatedAt: serverTimestamp(),
    });
    reuploadBatch.set(doc(memberDb, "contentItems", "long-1", "drafts", "draft-2"), {
      version: 2,
      draftKind: "pdf",
      videoUrl: "",
      fileDataUrl: "data:application/pdf;base64,JVBERi0xLjQK",
      fileName: "storyboard-v2.pdf",
      mimeType: "application/pdf",
      notes: "Updated storyboard",
      submittedByUid: "member-1",
      submittedByName: "Animation Team",
      submittedAt: serverTimestamp(),
    });
    await assertSucceeds(reuploadBatch.commit());

    // 9. Member edits Reference details with all optional fields populated + updatedBy tracking
    await assertSucceeds(
      setDoc(doc(memberDb, "contentItems", "full-1"), {
        ...baseContentItem("member-1"),
        submittedDate: "2026-12-14",
        isPriority: true,
        targetPostDate: "2026-12-20",
        gate1ReviewedBy: null,
        updatedByUid: "member-1",
        updatedByName: "Animation Team",
      })
    );
    await assertSucceeds(
      updateDoc(doc(memberDb, "contentItems", "full-1"), {
        title: "Updated Full Title",
        referenceNotes: "Updated reference notes",
        callToAction: "DM us today",
        updatedByUid: "member-1",
        updatedByName: "Animation Team",
        updatedAt: serverTimestamp(),
      })
    );
  });
  it("lets team members read social insights but keeps tokens and writes server-only", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "socialAccounts", "instagram"), { platform: "instagram", name: "Manan" });
      await setDoc(doc(db, "socialDaily", "instagram_2026-12-14"), { platform: "instagram", date: "2026-12-14", views: 10 });
      await setDoc(doc(db, "socialPosts", "instagram_1"), { platform: "instagram", postId: "1" });
      await setDoc(doc(db, "socialTokens", "instagram"), { payload: "v1:secret" });
      await setDoc(doc(db, "socialOAuthStates", "state-abc"), { platform: "instagram" });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = testEnv
      .authenticatedContext("member-1", { email: "member@manan.com" })
      .firestore();
    const managerDb = testEnv
      .authenticatedContext("manager-1", { email: "manager@manan.com" })
      .firestore();

    await assertFails(getDoc(doc(anonDb, "socialAccounts", "instagram")));
    await assertSucceeds(getDoc(doc(memberDb, "socialAccounts", "instagram")));
    await assertSucceeds(getDoc(doc(memberDb, "socialDaily", "instagram_2026-12-14")));
    await assertSucceeds(getDoc(doc(memberDb, "socialPosts", "instagram_1")));

    for (const db of [memberDb, managerDb]) {
      await assertFails(getDoc(doc(db, "socialTokens", "instagram")));
      await assertFails(getDoc(doc(db, "socialOAuthStates", "state-abc")));
      await assertFails(setDoc(doc(db, "socialTokens", "youtube"), { payload: "x" }));
      await assertFails(setDoc(doc(db, "socialAccounts", "youtube"), { platform: "youtube" }));
      await assertFails(updateDoc(doc(db, "socialDaily", "instagram_2026-12-14"), { views: 999 }));
      await assertFails(setDoc(doc(db, "socialPosts", "instagram_2"), { platform: "instagram" }));
      await assertFails(deleteDoc(doc(db, "socialAccounts", "instagram")));
    }
  });
  it("lets team members read website & app analytics but keeps writes server-only", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "analyticsSources", "website"), { source: "website", lastSyncStatus: "ok" });
      await setDoc(doc(db, "analyticsDaily", "website_2026-12-14"), { source: "website", date: "2026-12-14", activeUsers: 5 });
      await setDoc(doc(db, "analyticsBreakdowns", "website_30"), { source: "website", rangeDays: 30 });
      await setDoc(doc(db, "playReviews", "r1"), { reviewId: "r1", rating: 5 });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = testEnv
      .authenticatedContext("member-1", { email: "member@manan.com" })
      .firestore();
    const managerDb = testEnv
      .authenticatedContext("manager-1", { email: "manager@manan.com" })
      .firestore();

    await assertFails(getDoc(doc(anonDb, "analyticsDaily", "website_2026-12-14")));
    await assertSucceeds(getDoc(doc(memberDb, "analyticsSources", "website")));
    await assertSucceeds(getDoc(doc(memberDb, "analyticsDaily", "website_2026-12-14")));
    await assertSucceeds(getDoc(doc(memberDb, "analyticsBreakdowns", "website_30")));
    await assertSucceeds(getDoc(doc(memberDb, "playReviews", "r1")));

    for (const db of [memberDb, managerDb]) {
      await assertFails(setDoc(doc(db, "analyticsSources", "app"), { source: "app" }));
      await assertFails(updateDoc(doc(db, "analyticsDaily", "website_2026-12-14"), { activeUsers: 999 }));
      await assertFails(setDoc(doc(db, "analyticsBreakdowns", "website_7"), { source: "website" }));
      await assertFails(deleteDoc(doc(db, "playReviews", "r1")));
    }
  });
  it("lets team members read SEO data but keeps writes server-only", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "seoStatus", "website"), { siteUrl: "https://mananwellness.com" });
      await setDoc(doc(db, "seoAudits", "2026-12-18"), { date: "2026-12-18", pageCount: 17 });
      await setDoc(doc(db, "seoPages", "home"), { path: "/" });
      await setDoc(doc(db, "seoSearch", "30"), { rangeDays: 30 });
      await setDoc(doc(db, "seoSearchDaily", "2026-12-15"), { date: "2026-12-15", clicks: 3 });
    });

    const anonDb = testEnv.unauthenticatedContext().firestore();
    const memberDb = testEnv
      .authenticatedContext("member-1", { email: "member@manan.com" })
      .firestore();
    const managerDb = testEnv
      .authenticatedContext("manager-1", { email: "manager@manan.com" })
      .firestore();

    await assertFails(getDoc(doc(anonDb, "seoAudits", "2026-12-18")));
    await assertSucceeds(getDoc(doc(memberDb, "seoStatus", "website")));
    await assertSucceeds(getDoc(doc(memberDb, "seoAudits", "2026-12-18")));
    await assertSucceeds(getDoc(doc(memberDb, "seoPages", "home")));
    await assertSucceeds(getDoc(doc(memberDb, "seoSearch", "30")));
    await assertSucceeds(getDoc(doc(memberDb, "seoSearchDaily", "2026-12-15")));

    for (const db of [memberDb, managerDb]) {
      await assertFails(setDoc(doc(db, "seoStatus", "website"), { siteUrl: "x" }));
      await assertFails(updateDoc(doc(db, "seoAudits", "2026-12-18"), { pageCount: 1 }));
      await assertFails(deleteDoc(doc(db, "seoPages", "home")));
      await assertFails(setDoc(doc(db, "seoSearch", "7"), { rangeDays: 7 }));
      await assertFails(setDoc(doc(db, "seoSearchDaily", "2026-12-16"), { clicks: 1 }));
    }
  });
});
