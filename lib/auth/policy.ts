import type { Actor, Role, Status } from '../validation/effect';
const rank: Record<Role, number> = {
  viewer: 0,
  contributor: 1,
  reviewer: 2,
  admin: 3,
};
export const hasRole = (actual: Role, minimum: Role) =>
  rank[actual] >= rank[minimum];
export const editable = (s: Status) =>
  s === 'draft' || s === 'changes_requested';
export const transitions: Record<Status, Status[]> = {
  draft: ['submitted'],
  submitted: ['in_review', 'draft'],
  in_review: ['changes_requested', 'approved', 'rejected'],
  changes_requested: ['submitted'],
  approved: [],
  rejected: [],
};
export const canRead = (
  a: Actor,
  s: { submittedBy: string; reviewerId: string | null },
) =>
  a.id === s.submittedBy ||
  a.role === 'admin' ||
  (hasRole(a.role, 'reviewer') && a.id === s.reviewerId);
