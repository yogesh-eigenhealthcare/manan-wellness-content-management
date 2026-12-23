"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { auth, db, initClientAnalytics } from "@/lib/firebase";
import {
  normalizeRole,
  type RolePreassignment,
  type UserProfile,
  type UserRole,
} from "@/types/content";

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  teamUsers: UserProfile[];
  preassignments: RolePreassignment[];
  loading: boolean;
  role: UserRole | null;
  isAdmin: boolean;
  /** Admin or creator: submit ideas, edit scripts, upload drafts, publish. */
  canCreate: boolean;
  /** Admin or approver: comment, approve, request changes. */
  canReview: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (displayName: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  updateMemberRole: (targetUid: string, role: UserRole, teamTag?: string) => Promise<void>;
  saveRolePreassignment: (email: string, role: UserRole, teamTag: string) => Promise<void>;
  removeRolePreassignment: (email: string) => Promise<void>;
  /** Deletes the member's profile and invite so they can no longer get in. */
  removeMember: (targetUid: string, email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Access is invite-only. Returns null when the account may enter (creating its
 * profile on first sign-in), otherwise signs it out and returns the reason.
 * Mirrored by the `users` create rule in firestore.rules.
 */
async function admitUser(firebaseUser: User): Promise<string | null> {
  const userRef = doc(db, "users", firebaseUser.uid);
  if ((await getDoc(userRef)).exists()) return null;

  const email = firebaseUser.email ? normalizeEmail(firebaseUser.email) : "";
  const invite = email ? await getDoc(doc(db, "rolePreassignments", email)) : null;

  if (!invite?.exists()) {
    // Don't keep a login for someone who was never added.
    await deleteUser(firebaseUser).catch(() => firebaseSignOut(auth));
    return "This email has not been added to the team. Ask an admin to add it, then try again.";
  }

  if (!firebaseUser.emailVerified) {
    let message = `Verify your email first. We sent a link to ${email}; open it, then sign in.`;
    try {
      await sendEmailVerification(firebaseUser);
    } catch {
      message = `Verify your email first using the link sent to ${email}, or use Continue with Google.`;
    }
    await firebaseSignOut(auth);
    return message;
  }

  const data = invite.data() as Partial<RolePreassignment>;
  await setDoc(userRef, {
    uid: firebaseUser.uid,
    email,
    displayName: (firebaseUser.displayName?.trim() || email.split("@")[0]).slice(0, 100),
    photoURL: (firebaseUser.photoURL ?? "").slice(0, 1000),
    role: normalizeRole(data.role),
    teamTag: (typeof data.teamTag === "string" ? data.teamTag : "").slice(0, 60),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [teamUsers, setTeamUsers] = useState<UserProfile[]>([]);
  const [preassignments, setPreassignments] = useState<RolePreassignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void initClientAnalytics();
    const hadPendingRedirect =
      typeof window !== "undefined" &&
      sessionStorage.getItem("pendingGoogleRedirect") === "1";

    void getRedirectResult(auth)
      .then((result) => {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("pendingGoogleRedirect");
        }
        if (hadPendingRedirect && !result?.user && !auth.currentUser) {
          setAuthError(
            "Google sign-in popup was blocked by your browser and redirect storage was restricted. Please allow popups for this site in your browser's address bar and try Continue with Google again, or sign in with email."
          );
        }
      })
      .catch((err: unknown) => {
        if (typeof window !== "undefined") {
          sessionStorage.removeItem("pendingGoogleRedirect");
        }
        const code =
          typeof err === "object" && err !== null && "code" in err
            ? String((err as { code?: unknown }).code)
            : "";
        if (code === "auth/unauthorized-domain") {
          setAuthError(
            "This domain is not authorized in Firebase Authentication settings. Please add it to Authorized Domains."
          );
        } else {
          setAuthError(
            err instanceof Error ? err.message : "Google sign-in redirect failed."
          );
        }
      });
  }, []);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubTeam: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubTeam) {
        unsubTeam();
        unsubTeam = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setTeamUsers([]);
        setPreassignments([]);
        setLoading(false);
        return;
      }

      try {
        const refusal = await admitUser(firebaseUser);
        if (refusal) {
          setAuthError(refusal);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.error("Failed to check team access:", err);
        setAuthError("Could not check your access. Please sign in again.");
        setLoading(false);
        await firebaseSignOut(auth);
        return;
      }
      // Signed out or switched account while the check was running.
      if (auth.currentUser?.uid !== firebaseUser.uid) return;

      // `user` is set only once the profile is confirmed, so the dashboard
      // never renders for an account that is not on the team.
      unsubProfile = onSnapshot(doc(db, "users", firebaseUser.uid), (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserProfile;
          setProfile({ ...data, role: normalizeRole(data.role) });
          setUser(firebaseUser);
        } else if (!snap.metadata.fromCache) {
          setAuthError("Your access was removed. Ask an admin to add you again.");
          void firebaseSignOut(auth);
        }
        setLoading(false);
      });

      unsubTeam = onSnapshot(
        query(collection(db, "users"), orderBy("displayName", "asc")),
        (snap) => {
          setTeamUsers(
            snap.docs.map((d) => {
              const data = d.data() as UserProfile;
              return { ...data, role: normalizeRole(data.role) };
            })
          );
        },
        (err) => console.warn("Team list unavailable:", err)
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubTeam) unsubTeam();
    };
  }, []);

  const role = profile?.role ?? null;
  const isAdmin = role === "admin";
  const canCreate = isAdmin || role === "creator";
  const canReview = isAdmin || role === "approver";

  useEffect(() => {
    if (!isAdmin) {
      setPreassignments([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, "rolePreassignments"), orderBy("email", "asc")),
      (snap) => {
        setPreassignments(
          snap.docs.map((d) => {
            const data = d.data() as RolePreassignment;
            return { ...data, role: normalizeRole(data.role) };
          })
        );
      }
    );
    return () => unsub();
  }, [isAdmin]);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    // Open the popup synchronously inside the user-click call stack so async
    // Firebase Auth iframe/gapi initialization never loses browser user activation.
    let preOpened: Window | null = null;
    const originalOpen =
      typeof window !== "undefined" ? window.open.bind(window) : null;
    let handedOff = false;

    if (typeof window !== "undefined" && originalOpen) {
      const width = 500;
      const height = 620;
      const top = Math.max(Math.round((window.screen.availHeight - height) / 2), 0);
      const left = Math.max(Math.round((window.screen.availWidth - width) / 2), 0);
      try {
        preOpened = originalOpen(
          "about:blank",
          "mananGoogleAuthPopup",
          `width=${width},height=${height},top=${top},left=${left},menubar=no,toolbar=no,location=yes,status=no,scrollbars=yes`
        );
        if (preOpened && !preOpened.closed) {
          try {
            preOpened.document.title = "Signing in with Google...";
            preOpened.document.body.innerHTML =
              '<p style="font-family:system-ui,-apple-system,sans-serif;color:#093757;padding:24px;text-align:center;">Connecting to Google...</p>';
          } catch {
            // Ignore cross-origin/document write issues
          }
          window.open = ((
            url?: string | URL,
            target?: string,
            features?: string
          ) => {
            if (!handedOff && preOpened && !preOpened.closed) {
              handedOff = true;
              window.open = originalOpen;
              if (url) {
                preOpened.location.href = String(url);
              }
              return preOpened;
            }
            return originalOpen(url, target, features);
          }) as typeof window.open;
        }
      } catch {
        preOpened = null;
      }
    }

    try {
      await signInWithPopup(auth, provider);
    } catch (err: unknown) {
      if (preOpened && !handedOff && !preOpened.closed) {
        try {
          preOpened.close();
        } catch {
          // Ignore close failures
        }
      }
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        try {
          if (typeof window !== "undefined") {
            sessionStorage.setItem("pendingGoogleRedirect", "1");
          }
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr: unknown) {
          if (typeof window !== "undefined") {
            sessionStorage.removeItem("pendingGoogleRedirect");
          }
          const msg =
            redirectErr instanceof Error
              ? redirectErr.message
              : "Google sign-in redirect failed.";
          setAuthError(msg);
          throw redirectErr;
        }
      }
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError("Google sign-in window was closed before completing.");
        throw err;
      }
      if (code === "auth/unauthorized-domain") {
        const msg =
          "This domain is not authorized for Google Sign-In in Firebase Console.";
        setAuthError(msg);
        throw err;
      }
      setAuthError(err instanceof Error ? err.message : "Google sign-in failed.");
      throw err;
    } finally {
      if (typeof window !== "undefined" && originalOpen) {
        window.open = originalOpen;
      }
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Email sign-in failed.");
      throw err;
    }
  };

  const signUpWithEmail = async (displayName: string, email: string, password: string) => {
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (displayName.trim()) {
        // The invite check may already have signed this account out; a missing
        // display name is not worth replacing its message with an error.
        await updateProfile(cred.user, { displayName: displayName.trim() }).catch(() => {});
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Account creation failed.");
      throw err;
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  const updateMemberRole = async (
    targetUid: string,
    role: UserRole,
    teamTag?: string
  ) => {
    if (!isAdmin) {
      throw new Error("Only an admin can update team roles.");
    }
    const payload: Record<string, unknown> = {
      role,
      updatedAt: serverTimestamp(),
    };
    if (teamTag !== undefined) {
      payload.teamTag = teamTag.trim();
    }
    await updateDoc(doc(db, "users", targetUid), payload);
  };

  const saveRolePreassignment = async (
    email: string,
    role: UserRole,
    teamTag: string
  ) => {
    if (!isAdmin) {
      throw new Error("Only an admin can pre-assign roles.");
    }
    const normalized = normalizeEmail(email);
    await setDoc(doc(db, "rolePreassignments", normalized), {
      email: normalized,
      role,
      teamTag: teamTag.trim(),
      updatedAt: serverTimestamp(),
    });
  };

  const removeRolePreassignment = async (email: string) => {
    if (!isAdmin) {
      throw new Error("Only an admin can remove pre-assignments.");
    }
    const normalized = normalizeEmail(email);
    await deleteDoc(doc(db, "rolePreassignments", normalized));
  };

  const removeMember = async (targetUid: string, email: string) => {
    if (!isAdmin) {
      throw new Error("Only an admin can remove team members.");
    }
    const batch = writeBatch(db);
    batch.delete(doc(db, "users", targetUid));
    batch.delete(doc(db, "rolePreassignments", normalizeEmail(email)));
    await batch.commit();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        teamUsers,
        preassignments,
        loading,
        role,
        isAdmin,
        canCreate,
        canReview,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        signOut,
        updateMemberRole,
        saveRolePreassignment,
        removeRolePreassignment,
        removeMember,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
