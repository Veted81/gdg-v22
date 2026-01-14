/*
  # Create signals table for push notification triggers

  1. New Tables
    - `signals`
      - `id` (uuid, primary key)
      - `event_id` (uuid, foreign key to events)
      - `sender_id` (uuid, foreign key to auth.users)
      - `recipient_ids` (uuid[], array of user IDs to notify)
      - `type` (text, type of signal: new-event, reminder, etc.)
      - `status` (text, processing status: pending, sent, failed)
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on `signals` table
    - Users can insert signals for events they created
    - Users can view signals they sent

  3. Indexes
    - Index on event_id for fast lookups
    - Index on sender_id for user's sent signals
*/

CREATE TABLE IF NOT EXISTS signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_ids uuid[] NOT NULL DEFAULT '{}',
  type text NOT NULL DEFAULT 'new-event',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz DEFAULT now(),
  CONSTRAINT signals_type_check CHECK (type IN ('new-event', 'reminder', 'update')),
  CONSTRAINT signals_status_check CHECK (status IN ('pending', 'processing', 'sent', 'failed'))
);

CREATE INDEX IF NOT EXISTS idx_signals_event_id ON signals(event_id);
CREATE INDEX IF NOT EXISTS idx_signals_sender_id ON signals(sender_id);
CREATE INDEX IF NOT EXISTS idx_signals_status ON signals(status);

ALTER TABLE signals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can insert signals for own events"
  ON signals FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = sender_id AND
    EXISTS (
      SELECT 1 FROM events
      WHERE events.id = event_id
      AND events.created_by = auth.uid()
    )
  );

CREATE POLICY "Users can view own sent signals"
  ON signals FOR SELECT
  TO authenticated
  USING (auth.uid() = sender_id);

CREATE POLICY "Users can update own signals"
  ON signals FOR UPDATE
  TO authenticated
  USING (auth.uid() = sender_id)
  WITH CHECK (auth.uid() = sender_id);
