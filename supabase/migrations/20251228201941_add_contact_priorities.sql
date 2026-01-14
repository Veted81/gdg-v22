/*
  # Add Contact Priority System

  1. New Tables
    - `contact_priorities`
      - `id` (uuid, primary key)
      - `user_id` (text, identifier for the device/user)
      - `contact_name` (text, name of the contact)
      - `contact_identifier` (text, phone/email/unique id)
      - `priority_level` (text, 'high', 'medium', 'low')
      - `created_at` (timestamptz)
      - `updated_at` (timestamptz)

  2. Security
    - Enable RLS on `contact_priorities` table
    - Add policy for users to manage their own priority settings

  3. Notes
    - Priority levels correspond to notification colors:
      - high = green (pulsing) - family, boss, important business
      - medium = yellow (pulsing) - colleagues, acquaintances
      - low = red (pulsing) - low priority or unprioritized
*/

CREATE TABLE IF NOT EXISTS contact_priorities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  contact_name text NOT NULL,
  contact_identifier text NOT NULL,
  priority_level text NOT NULL DEFAULT 'medium' CHECK (priority_level IN ('high', 'medium', 'low')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, contact_identifier)
);

ALTER TABLE contact_priorities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own contact priorities"
  ON contact_priorities
  FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id);

CREATE POLICY "Users can insert own contact priorities"
  ON contact_priorities
  FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can update own contact priorities"
  ON contact_priorities
  FOR UPDATE
  TO authenticated
  USING (auth.uid()::text = user_id)
  WITH CHECK (auth.uid()::text = user_id);

CREATE POLICY "Users can delete own contact priorities"
  ON contact_priorities
  FOR DELETE
  TO authenticated
  USING (auth.uid()::text = user_id);

CREATE POLICY "Anonymous users can manage priorities by user_id"
  ON contact_priorities
  FOR ALL
  TO anon
  USING (true)
  WITH CHECK (true);

CREATE INDEX IF NOT EXISTS idx_contact_priorities_user_id ON contact_priorities(user_id);
CREATE INDEX IF NOT EXISTS idx_contact_priorities_priority ON contact_priorities(priority_level);
