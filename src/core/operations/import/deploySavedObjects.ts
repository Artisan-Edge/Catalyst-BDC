import type { DatasphereRequestor } from '../../../types/requestor';
import type { AsyncResult } from '../../../types/result';
import { ok, err } from '../../../types/result';
import { debug } from '../../utils/logging';
import { deployObjects } from './deployObjects';
import { resolveObjectIds } from './resolveObjectIds';

export interface DeploySavedObjectsResult {
    // The names asked for, and the object IDs the deploy was sent for (same order)
    names: string[];
    objectIds: string[];
}

// Deploys objects already saved in the space, by technical name, without saving them again: the names are resolved to
// object IDs through designObjects (the lookup importCsn uses after a background import), then deployObjects. Nothing
// is deployed when a name is not in the space. Like importCsn, it returns once Datasphere accepted the request; the
// deployment runs on, and its outcome shows in the objects' status
export async function deploySavedObjects(
    requestor: DatasphereRequestor,
    spaceName: string,
    spaceId: string,
    technicalNames: string[],
): AsyncResult<DeploySavedObjectsResult> {
    const names = [...new Set(technicalNames)];
    if (names.length === 0) return err(new Error('Deploy saved objects: no object names given'));

    const [found, resolveErr] = await resolveObjectIds(requestor, spaceName, names);
    if (resolveErr) return err(resolveErr);
    const missing = names.filter(name => !found.has(name));
    if (missing.length > 0) return err(new Error(`Deploy saved objects: not in space ${spaceName}: ${missing.join(', ')} (nothing was deployed)`));

    const objectIds = names.map(name => found.get(name) ?? '');
    debug(`Deploying ${names.length} saved objects: ${names.join(', ')}`);
    const [, deployErr] = await deployObjects(requestor, spaceName, spaceId, objectIds);
    if (deployErr) return err(deployErr);
    return ok({ names, objectIds });
}
