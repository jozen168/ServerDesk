import { invoke } from "@tauri-apps/api/core";
import { describe, expect, it, vi } from "vitest";
import { checkCredentialStore } from "@/services/security";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

describe("security service", () => {
  it("checks the credential store with the registered command", async () => {
    vi.mocked(invoke).mockResolvedValue(undefined);

    await expect(checkCredentialStore()).resolves.toBeUndefined();
    expect(invoke).toHaveBeenCalledWith("check_credential_store");
  });
});
