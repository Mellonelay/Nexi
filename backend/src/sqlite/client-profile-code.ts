// Allocation expression for a USER insert inside BEGIN IMMEDIATE only.
// All persisted User codes, including ADMIN and archived profiles, occupy
// the same unique six-digit range. A null result means exhaustion.
export const AVAILABLE_CLIENT_PROFILE_CODE_SQL = `CASE
  WHEN NOT EXISTS (SELECT 1 FROM "User" WHERE "userCode" = 100000) THEN 100000
  ELSE (
    SELECT occupied."userCode" + 1
    FROM "User" occupied
    WHERE occupied."userCode" >= 100000 AND occupied."userCode" < 999999
      AND NOT EXISTS (SELECT 1 FROM "User" next WHERE next."userCode" = occupied."userCode" + 1)
    ORDER BY occupied."userCode" ASC
    LIMIT 1
  )
END`;
