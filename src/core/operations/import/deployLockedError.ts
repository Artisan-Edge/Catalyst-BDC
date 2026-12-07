// A deploy Datasphere refuses because another deployment holds an object it needs ("Deployment cannot be started as
// another "Deployment" initiated by "<user>" is using the required artifact "<name>". Re-try after some time.", seen
// 2026-12-04 in a tenant notification). Datasphere does not retry it; the caller may, once the other deployment ends.
// `code` tells it apart without instanceof (a caller that loads the library dynamically has no class to compare).

export const DEPLOY_LOCKED = 'DEPLOY_LOCKED';
const LOCKED_TEXT = /is using the required artifact|re-?try after some time/i;

export class DeployLockedError extends Error {
    readonly code = DEPLOY_LOCKED;
}

export function isDeployLockedText(text: string): boolean {
    return LOCKED_TEXT.test(text);
}
