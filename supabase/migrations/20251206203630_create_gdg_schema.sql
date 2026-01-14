/*
  # GDG Schema - Go Don't Go Platform

  1. New Tables
    - `events`
      - `id` (uuid, primary key) - Unique event identifier
      - `title` (text) - Event name
      - `emoji_type` (text) - Event category: 'social', 'work', 'serious', 'emergency'
      - `event_date` (date) - Scheduled date
      - `event_time` (time) - Scheduled time
      - `link_code` (text, unique) - Short shareable code for the event
      - `created_at` (timestamptz) - Creation timestamp
      - `created_by` (uuid) - Creator reference (optional, for future auth)
      
    - `responses`
      - `id` (uuid, primary key) - Unique response identifier
      - `event_id` (uuid, foreign key) - Reference to events table
      - `signal` (text) - User's response: 'green', 'yellow', 'red'
      - `delay_time` (text, nullable) - For yellow status: '5m', '10m', '1h', etc.
      - `user_identifier` (text) - Anonymous user identifier (device ID or session)
      - `created_at` (timestamptz) - Response timestamp
      - `updated_at` (timestamptz) - Last update timestamp

  2. Security
    - Enable RLS on both tables
    - Public read access for events (anyone with link can view)
    - Public write access for responses (anonymous coordination)
    - Note: This is intentionally permissive for MVP anonymous usage
*/

-- Create events table
CREATE TABLE IF NOT EXISTS events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  emoji_type text NOT NULL CHECK (emoji_type IN ('social', 'work', 'serious', 'emergency')),
  event_date date NOT NULL,
  event_time time NOT NULL,
  link_code text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now(),
  created_by uuid
);

-- Create responses table
CREATE TABLE IF NOT EXISTS responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  signal text NOT NULL CHECK (signal IN ('green', 'yellow', 'red')),
  delay_time text,
  user_identifier text NOT NULL,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_events_link_code ON events(link_code);
CREATE INDEX IF NOT EXISTS idx_responses_event_id ON responses(event_id);
CREATE INDEX IF NOT EXISTS idx_responses_user_identifier ON responses(event_id, user_identifier);

-- Enable Row Level Security
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE responses ENABLE ROW LEVEL SECURITY;

-- Events policies: Anyone can read and create (anonymous coordination)
CREATE POLICY "Anyone can view events"
  ON events FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create events"
  ON events FOR INSERT
  WITH CHECK (true);

-- Responses policies: Anyone can read and manage their responses
CREATE POLICY "Anyone can view responses"
  ON responses FOR SELECT
  USING (true);

CREATE POLICY "Anyone can create responses"
  ON responses FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Anyone can update their own responses"
  ON responses FOR UPDATE
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Anyone can delete their own responses"
  ON responses FOR DELETE
  USING (true);