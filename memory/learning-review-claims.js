import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

export function claimPostTaskReview(directory, taskIdentity) {
  const digest = createHash('sha256').update(taskIdentity).digest('hex');
  const claimsDirectory = path.join(directory, '.guarana', 'learning-review-claims');
  fs.mkdirSync(claimsDirectory, { recursive: true, mode: 0o700 });
  const file = path.join(claimsDirectory, `${digest}.json`);
  let descriptor;
  try {
    descriptor = fs.openSync(file, 'wx', 0o600);
    fs.writeFileSync(descriptor, `${JSON.stringify({ task: digest, status: 'claimed' })}\n`, 'utf8');
    fs.fsyncSync(descriptor);
    return { file, digest };
  } catch (error) {
    if (error.code === 'EEXIST') return null;
    throw error;
  } finally {
    if (descriptor !== undefined) fs.closeSync(descriptor);
  }
}

export function finishPostTaskReviewClaim(claim, status) {
  if (!claim || !['success', 'proposal', 'no_change', 'unavailable', 'failure'].includes(status)) return;
  if (status === 'proposal') status = 'success';
  const temporary = `${claim.file}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(temporary, `${JSON.stringify({ task: claim.digest, status })}\n`, { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, claim.file);
  } catch {
    try { fs.rmSync(temporary, { force: true }); } catch { /* best effort status recording */ }
  }
}
