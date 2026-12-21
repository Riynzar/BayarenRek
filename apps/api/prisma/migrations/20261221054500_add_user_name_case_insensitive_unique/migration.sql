-- Enforce case-insensitive unique display names across users (preserving user-chosen casing).
CREATE UNIQUE INDEX "User_name_lower_key" ON "User" (LOWER(BTRIM("name")));
