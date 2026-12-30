import { invoke } from "@tauri-apps/api/core";

export const securityCommands = {
  checkCredentialStore: "check_credential_store",
} as const;

export function checkCredentialStore(): Promise<void> {
  return invoke<void>(securityCommands.checkCredentialStore);
}
