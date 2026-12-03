// SPDX-License-Identifier: AGPL-3.0-only
import { type Kysely, sql } from 'kysely';

// Sign-up by invitation only: user roles, and invitation links usable a number of times until
// they expire or are revoked. The first account is created by the setup page and is an admin.

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE app_user
      ADD COLUMN role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));
    -- Instances that already have accounts: the oldest one becomes the administrator.
    UPDATE app_user SET role = 'admin'
      WHERE id = (SELECT id FROM app_user ORDER BY created_at, id LIMIT 1);

    -- The token is kept so that admins can copy the link again; it can be revoked, and it
    -- stops working once expired or used up.
    CREATE TABLE invitation (
      id uuid PRIMARY KEY DEFAULT uuidv7(),
      token text NOT NULL UNIQUE,
      note text CHECK (length(note) <= 200),
      max_uses integer NOT NULL CHECK (max_uses > 0),
      use_count integer NOT NULL DEFAULT 0 CHECK (use_count >= 0 AND use_count <= max_uses),
      expires_at timestamptz NOT NULL,
      revoked_at timestamptz,
      created_by uuid REFERENCES app_user (id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX invitation_created_at_idx ON invitation (created_at);

    ALTER TABLE app_user
      ADD COLUMN invitation_id uuid REFERENCES invitation (id) ON DELETE SET NULL;
    CREATE INDEX app_user_invitation_id_idx ON app_user (invitation_id);
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    ALTER TABLE app_user DROP COLUMN invitation_id;
    DROP TABLE invitation;
    ALTER TABLE app_user DROP COLUMN role;
  `.execute(db);
}
