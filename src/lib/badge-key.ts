/** Cache key of a per-student, per-lecture readiness badge: the user is part of it, or a persona switch shows stale data. */
export const badgeKey = (userId: string | undefined, lectureId: string): string => `${userId ?? ''}:${lectureId}`
