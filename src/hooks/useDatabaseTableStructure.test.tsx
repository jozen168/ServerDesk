import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDatabaseTableStructure } from "@/hooks/useDatabaseTableStructure";
import {
  getTableDependencies,
  listColumns,
  listConstraints,
  listIndexes,
} from "@/services/databaseDiscovery";

vi.mock("@/lib/tauri", () => ({ isTauriRuntime: () => true }));
vi.mock("@/services/databaseDiscovery", () => ({
  getTableDependencies: vi.fn(),
  listColumns: vi.fn(),
  listConstraints: vi.fn(),
  listIndexes: vi.fn(),
}));

const emptyPage = { items: [], limit: 100, offset: 0, hasMore: false, total: 0 };

type ColumnsPage = Awaited<ReturnType<typeof listColumns>>;

function columnsPage(name: string): ColumnsPage {
  return { ...emptyPage, items: [{ name }] } as unknown as ColumnsPage;
}

function input(table: string) {
  return { profileId: "profile-1", database: "app", schema: "public", table, connected: true };
}

describe("useDatabaseTableStructure", () => {
  beforeEach(() => {
    vi.mocked(listColumns).mockReset();
    vi.mocked(listIndexes).mockReset().mockResolvedValue(emptyPage);
    vi.mocked(listConstraints).mockReset().mockResolvedValue(emptyPage);
    vi.mocked(getTableDependencies)
      .mockReset()
      .mockResolvedValue({} as Awaited<ReturnType<typeof getTableDependencies>>);
  });

  it("drops skipped tables and shows only the final table after rapid switching", async () => {
    const pending: Array<() => void> = [];
    vi.mocked(listColumns).mockImplementation(
      (_profileId, ref) =>
        new Promise((resolve) => pending.push(() => resolve(columnsPage(`${ref.table}_id`)))),
    );

    const { result, rerender } = renderHook((props) => useDatabaseTableStructure(props), {
      initialProps: input("a"),
    });
    await waitFor(() => expect(listColumns).toHaveBeenCalledTimes(1));
    for (const table of ["b", "c", "a", "d"]) {
      rerender(input(table));
    }
    expect(result.current.columns.status).toBe("loading");

    await act(async () => pending.shift()?.());
    await waitFor(() => expect(listColumns).toHaveBeenCalledTimes(2));
    // The late response for the first table must not appear under the last one.
    expect(result.current.columns.status).toBe("loading");
    await act(async () => pending.shift()?.());

    await waitFor(() => expect(result.current.dependencies.status).toBe("ready"));
    expect(result.current.columns).toMatchObject({ status: "ready", data: [{ name: "d_id" }] });
    expect(vi.mocked(listColumns).mock.calls.map(([, ref]) => ref.table)).toEqual(["a", "d"]);
    expect(listIndexes).toHaveBeenCalledTimes(1);
  });

  it("keeps loading the other resources when one of them fails", async () => {
    vi.mocked(listColumns).mockRejectedValue({ code: "permission", message: "denied" });
    const { result } = renderHook(() => useDatabaseTableStructure(input("a")));
    await waitFor(() => expect(result.current.dependencies.status).toBe("ready"));
    expect(result.current.columns).toMatchObject({
      status: "error",
      error: { code: "permission" },
    });
    expect(result.current.indexes.status).toBe("ready");
  });
});
