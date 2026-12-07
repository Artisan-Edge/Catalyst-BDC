import type { DatasphereRequestor } from '../../../types/requestor';
import type { AsyncResult } from '../../../types/result';
import { ok, err } from '../../../types/result';
import { checkResponse } from '../../http/checkResponse';
import { debug } from '../../utils/logging';
import { DeployLockedError, isDeployLockedText } from './deployLockedError';

// Asks Datasphere to deploy saved objects (what the Data Builder's Deploy does); the deployment runs on after the
// answer. A refusal because another deployment holds a required object is a DeployLockedError
export async function deployObjects(
    requestor: DatasphereRequestor,
    spaceName: string,
    spaceId: string,
    objectIds: string[],
): AsyncResult<string> {
    debug(`Deploying ${objectIds.length} objects via /dwaas-core/deploy/...`);

    const payload = {
        folderGuid: spaceId,
        objectIds,
        spaceName,
    };

    const [response, reqErr] = await requestor.request({
        method: 'POST',
        path: `/dwaas-core/deploy/${spaceName}/objects`,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    const [body, checkErr] = await checkResponse(response, reqErr, `Deploy objects (${objectIds.length})`);
    if (checkErr && isDeployLockedText(checkErr.message)) return err(new DeployLockedError(checkErr.message));
    if (checkErr) return err(checkErr);
    return ok(body);
}
