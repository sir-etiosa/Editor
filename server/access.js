/**
 * Single place that decides what a user may do with a document.
 * Roles, strongest first: owner > editor > viewer.
 */
export const CAPABILITIES = {
  owner: { read: true, edit: true, rename: true, share: true, delete: true },
  editor: { read: true, edit: true, rename: true, share: false, delete: false },
  viewer: { read: true, edit: false, rename: false, share: false, delete: false },
};

export function roleFor(db, documentId, userId) {
  const row = db
    .prepare(
      `SELECT CASE WHEN d.owner_id = @userId THEN 'owner' ELSE s.role END AS role
         FROM documents d
         LEFT JOIN document_shares s ON s.document_id = d.id AND s.user_id = @userId
        WHERE d.id = @documentId`,
    )
    .get({ documentId, userId });
  if (!row) return { exists: false, role: null };
  return { exists: true, role: row.role ?? null };
}

export function can(role, action) {
  return Boolean(role && CAPABILITIES[role]?.[action]);
}
