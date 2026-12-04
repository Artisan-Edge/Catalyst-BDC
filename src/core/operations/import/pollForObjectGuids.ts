import type { DatasphereRequestor } from '../../../types/requestor';
import type { AsyncResult } from '../../../types/result';
import { ok, err } from '../../../types/result';
import { debug } from '../../utils/logging';
import { resolveObjectIds } from './resolveObjectIds';

const POLL_INTERVAL_MS = 10_000;
const MAX_POLL_ATTEMPTS = 60;
const OPERATION = 'pollForObjectGuids';

interface PollResult {
    objectIds: string[];
    foundNames: string[];
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

export async function pollForObjectGuids(
    requestor: DatasphereRequestor,
    spaceName: string,
    definitionNames: string[],
): AsyncResult<PollResult> {
    const targetNames = new Set(definitionNames);
    const targetCount = targetNames.size;

    debug(`Polling designObjects for ${targetCount} definitions (max ${MAX_POLL_ATTEMPTS} attempts, ${POLL_INTERVAL_MS / 1000}s interval)...`);

    for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt++) {
        await sleep(POLL_INTERVAL_MS);

        const [found, fetchErr] = await resolveObjectIds(requestor, spaceName, targetNames, OPERATION);
        if (fetchErr) return err(fetchErr);

        const pct = Math.round((found.size / targetCount) * 100);
        debug(`Poll ${attempt}/${MAX_POLL_ATTEMPTS}: ${found.size}/${targetCount} definitions found (${pct}%)`);

        if (found.size < targetCount) continue;

        const objectIds = Array.from(found.values());
        const foundNames = Array.from(found.keys());
        return ok({ objectIds, foundNames });
    }

    // Timed out — do a final check to report what's missing
    const [lastCheck] = await resolveObjectIds(requestor, spaceName, targetNames, OPERATION);
    const foundSet = lastCheck ? new Set(lastCheck.keys()) : new Set<string>();
    const missing = definitionNames.filter(n => !foundSet.has(n));

    return err(new Error(
        `pollForObjectGuids: timed out after ${MAX_POLL_ATTEMPTS * POLL_INTERVAL_MS / 1000}s. ` +
        `Missing ${missing.length}/${targetCount} definitions: ${missing.slice(0, 10).join(', ')}` +
        (missing.length > 10 ? ` ... and ${missing.length - 10} more` : ''),
    ));
}
