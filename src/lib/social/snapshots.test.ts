import { describe, expect, it } from "vitest";
import { deriveFromSnapshots } from "./snapshots";

describe("deriveFromSnapshots", () => {
  it("returns the change between two daily snapshots", () => {
    expect(
      deriveFromSnapshots(
        { lifetimeViews: 10_000, snapshotSubscribers: 500 },
        { lifetimeViews: 10_450, snapshotSubscribers: 504 }
      )
    ).toEqual({ views: 450, newFollowers: 4 });
  });

  it("clamps negative view corrections and allows subscriber loss", () => {
    expect(
      deriveFromSnapshots(
        { lifetimeViews: 10_000, snapshotSubscribers: 500 },
        { lifetimeViews: 9_990, snapshotSubscribers: 498 }
      )
    ).toEqual({ views: 0, newFollowers: -2 });
  });

  it("needs a previous snapshot and at least one comparable value", () => {
    expect(deriveFromSnapshots(null, { lifetimeViews: 1, snapshotSubscribers: 1 })).toBeNull();
    expect(
      deriveFromSnapshots(
        { lifetimeViews: null, snapshotSubscribers: null },
        { lifetimeViews: 5, snapshotSubscribers: 5 }
      )
    ).toBeNull();
    expect(
      deriveFromSnapshots(
        { lifetimeViews: 100, snapshotSubscribers: null },
        { lifetimeViews: 160, snapshotSubscribers: 7 }
      )
    ).toEqual({ views: 60, newFollowers: null });
  });
});
