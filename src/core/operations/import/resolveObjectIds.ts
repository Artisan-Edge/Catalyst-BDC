import { z } from 'zod';
import type { DatasphereRequestor } from '../../../types/requestor';
import type { AsyncResult } from '../../../types/result';
import { ok, err } from '../../../types/result';
import { safeJsonParse } from '../../utils/json';

const DesignObjectsSchema = z.object({
    results: z.array(z.object({
        space_id: z.string(),
        id: z.string(),
        name: z.string(),
    }).passthrough()),
});

// Name -> object ID (GUID) of the space's design-time objects among `names`, from /deepsea/repository/{space}/designObjects;
// a name the space does not hold is absent from the map
export async function resolveObjectIds(
    requestor: DatasphereRequestor,
    spaceName: string,
    names: Iterable<string>,
    operation = 'Resolve object IDs',
): AsyncResult<Map<string, string>> {
    const targetNames = new Set(names);
    const [response, reqErr] = await requestor.request({
        method: 'GET',
        path: `/deepsea/repository/${spaceName}/designObjects`,
        headers: { 'Accept': 'application/json' },
    });

    if (reqErr) return err(reqErr);
    if (!response) return err(new Error(`${operation}: No response from designObjects`));

    const body = await response.text();
    if (!response.ok) return err(new Error(`${operation}: HTTP ${response.status} — ${body.substring(0, 500)}`));

    const [parsed, parseErr] = safeJsonParse(body, DesignObjectsSchema);
    if (parseErr) return err(new Error(`${operation}: parse failed — ${parseErr.message}`));

    const found = new Map<string, string>();
    for (const obj of parsed.results) {
        if (targetNames.has(obj.name)) found.set(obj.name, obj.id);
    }

    return ok(found);
}
