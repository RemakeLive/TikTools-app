-- Convert the seeded canonical receipts to their pre-migration wire keys.
UPDATE competition_contributions SET event_identity = 'tiktok.chat:123';
UPDATE competition_scored_contributions SET source = 'tiktok.like';
PRAGMA application_id = 5;
