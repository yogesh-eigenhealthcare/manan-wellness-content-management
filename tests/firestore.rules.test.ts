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
      for (const [uid, role] of [["approver-1", "approver"], ["creator-1", "creator"]]) {
        await setDoc(doc(db, "users", uid), {
          uid,
          email: `${uid}@manan.com`,
          displayName: uid,
          photoURL: "",
          role,
          teamTag: "",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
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
      authorRole: "creator",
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
  it("limits approvers to comments and review, and creators to content", async () => {
    const dbFor = (uid: string) =>
      testEnv.authenticatedContext(uid, { email: `${uid}@manan.com` }).firestore();
    const creator = dbFor("creator-1");
    const approver = dbFor("approver-1");
    const item = () => doc(creator, "contentItems", "r1");
    const asApprover = () => doc(approver, "contentItems", "r1");
    const comment = (db: typeof creator, id: string, uid: string, role: string) =>
      setDoc(doc(db, "contentItems", "r1", "comments", id), {
        authorUid: uid,
        authorName: uid,
        authorRole: role,
        actionType: "comment",
        draftVersion: null,
        timestampLabel: null,
        body: "note",
        createdAt: serverTimestamp(),
      });

    await assertFails(
      setDoc(doc(approver, "contentItems", "x"), baseContentItem("approver-1"))
    );
    await assertSucceeds(setDoc(item(), baseContentItem("creator-1")));
    await assertSucceeds(updateDoc(item(), { scriptText: "Hook" }));
    await assertFails(updateDoc(asApprover(), { scriptText: "Changed" }));
    const script = (db: typeof creator, uid: string) =>
      setDoc(doc(db, "contentItems", "r1", "scripts", "current"), {
        fileName: "script.pdf",
        fileDataUrl: "data:application/pdf;base64,AA==",
        uploadedByUid: uid,
        uploadedAt: serverTimestamp(),
      });
    await assertSucceeds(script(creator, "creator-1"));
    await assertFails(script(approver, "approver-1"));
    await assertSucceeds(getDoc(doc(approver, "contentItems", "r1", "scripts", "current")));
    await assertSucceeds(updateDoc(item(), { platforms: ["instagram", "youtube"] }));
    await assertFails(updateDoc(item(), { platforms: ["tiktok"] }));
    await assertFails(comment(creator, "c1", "creator-1", "creator"));
    await assertSucceeds(comment(approver, "c2", "approver-1", "approver"));
    await assertFails(updateDoc(item(), { status: "approved_for_production" }));
    await assertFails(
      updateDoc(asApprover(), { status: "approved_for_production", title: "Changed" })
    );
    await assertSucceeds(
      updateDoc(asApprover(), {
        status: "approved_for_production",
        gate1ReviewedBy: "approver-1",
        gate1ReviewedAt: serverTimestamp(),
        gate1Feedback: "",
      })
    );
    const draft = (status: string, version: number) =>
      updateDoc(item(), {
        status,
        latestDraftUrl: "https://youtu.be/abc",
        latestDraftVersion: version,
      });
    await assertSucceeds(draft("draft_review", 1));
    await assertSucceeds(updateDoc(asApprover(), { status: "changes_requested" }));
    await assertFails(draft("draft_review", 2));
    await assertSucceeds(draft("changes_done", 2));
    await assertFails(updateDoc(item(), { status: "approved_to_post" }));
    await assertSucceeds(updateDoc(asApprover(), { status: "approved_to_post" }));
    await assertFails(deleteDoc(asApprover()));
    await assertFails(
      updateDoc(doc(approver, "users", "creator-1"), { role: "approver" })
    );
  });

  it("stays within rule limits when every item field is filled", async () => {
    const dbFor = (uid: string) =>
      testEnv.authenticatedContext(uid, { email: `${uid}@manan.com` }).firestore();
    const creator = dbFor("creator-1");
    const item = () => doc(creator, "contentItems", "full");
    const by = (uid: string) => ({ updatedByUid: uid, updatedByName: uid });

    await assertSucceeds(
      setDoc(item(), {
        ...baseContentItem("creator-1"),
        ...by("creator-1"),
        submittedDate: "2026-12-23",
        isPriority: true,
        latestDraftKind: null,
        latestDraftName: null,
        platforms: ["instagram", "youtube", "linkedin"],
        scriptFileName: "script.pdf",
      })
    );
    await assertSucceeds(updateDoc(item(), { scriptText: "Hook", ...by("creator-1") }));
    for (const uid of ["approver-1", "manager-1"]) {
      await assertSucceeds(
        updateDoc(doc(dbFor(uid), "contentItems", "full"), {
          status: uid === "approver-1" ? "approved_for_production" : "in_production",
          ...(uid === "approver-1"
            ? { gate1ReviewedBy: uid, gate1ReviewedAt: serverTimestamp(), gate1Feedback: "ok" }
            : {}),
          ...by(uid),
        })
      );
    }
    await assertSucceeds(
      updateDoc(item(), {
        status: "draft_review",
        latestDraftUrl: "https://youtu.be/abc",
        latestDraftKind: "video",
        latestDraftVersion: 1,
        ...by("creator-1"),
      })
    );
    await assertSucceeds(
      updateDoc(doc(dbFor("approver-1"), "contentItems", "full"), {
        status: "changes_requested",
        gate2ReviewedBy: "approver-1",
        gate2ReviewedAt: serverTimestamp(),
        gate2Feedback: "tighten",
        ...by("approver-1"),
      })
    );
  });

  it("admits only verified emails an admin added, and lets admins remove them", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "rolePreassignments", "new@manan.com"), {
        email: "new@manan.com",
        role: "approver",
        teamTag: "",
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(ctx.firestore(), "contentItems", "secret"), { title: "x" });
    });
    const as = (uid: string, email: string, verified: boolean) =>
      testEnv.authenticatedContext(uid, { email, email_verified: verified }).firestore();
    const profile = (uid: string, email: string, role: string) => ({
      uid,
      email,
      displayName: uid,
      photoURL: "",
      role,
      teamTag: "",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const stranger = as("stranger", "stranger@x.com", true);
    await assertSucceeds(getDoc(doc(stranger, "users", "stranger")));
    await assertFails(getDoc(doc(stranger, "users", "creator-1")));
    await assertFails(getDoc(doc(stranger, "contentItems", "secret")));
    await assertFails(
      setDoc(doc(stranger, "users", "stranger"), profile("stranger", "stranger@x.com", "creator"))
    );

    const unverified = as("new-1", "new@manan.com", false);
    await assertFails(
      setDoc(doc(unverified, "users", "new-1"), profile("new-1", "new@manan.com", "approver"))
    );

    const invited = as("new-1", "new@manan.com", true);
    await assertFails(
      setDoc(doc(invited, "users", "new-1"), profile("new-1", "new@manan.com", "admin"))
    );
    await assertSucceeds(
      setDoc(doc(invited, "users", "new-1"), profile("new-1", "new@manan.com", "approver"))
    );
    await assertSucceeds(getDoc(doc(invited, "contentItems", "secret")));

    const admin = as("manager-1", "manager@manan.com", true);
    await assertFails(deleteDoc(doc(invited, "users", "creator-1")));
    await assertFails(deleteDoc(doc(admin, "users", "manager-1")));
    const removal = writeBatch(admin);
    removal.delete(doc(admin, "users", "new-1"));
    removal.delete(doc(admin, "rolePreassignments", "new@manan.com"));
    await assertSucceeds(removal.commit());
    await assertFails(getDoc(doc(invited, "contentItems", "secret")));
    await assertFails(
      setDoc(doc(invited, "users", "new-1"), profile("new-1", "new@manan.com", "approver"))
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
