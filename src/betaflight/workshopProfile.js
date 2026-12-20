import { videoProfile } from './videoProfile.js';

// The stock model name does not identify a build or its installed video pair.
// This capability is advertised only by a server with a workshop-aware engine.
export const workshopProtocol = 'quadro-workshop/2';

export function profileIssues(spec, profile) {
  const format = videoProfile(spec.id, spec.hd);
  const fields = ['buildKey', 'hd', 'massG', 'cells', 'capacityMah'];
  const issues = fields.filter(k => spec[k] !== profile?.[k]);
  if (typeof spec.hd !== 'boolean' || !spec.buildKey) issues.push('assembly');
  if (profile?.cols !== format.cols || profile?.rows !== format.rows) issues.push('OSD');
  return issues;
}
