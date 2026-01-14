/*
  # Add delay tracking fields to responses table

  1. New Columns
    - `delay_reason` (text) - Reason for delay: traffic, accident, work, family, health, other
    - `share_location` (boolean) - Whether user authorized live location sharing
    - `location_timer` (text) - Duration for location sharing: 15m, 30m, 1h, arrival, custom
    - `release_ticket` (boolean) - Whether user is releasing their ticket for resale

  2. New Columns on Events
    - `has_tickets` (boolean) - Whether event has limited tickets (for ticket release feature)

  3. Security
    - No changes to RLS policies (existing policies cover these columns)

  4. Notes
    - All new columns are nullable to maintain backward compatibility
    - Privacy-first design: location data is transient and revocable
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'responses' AND column_name = 'delay_reason'
  ) THEN
    ALTER TABLE responses ADD COLUMN delay_reason text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'responses' AND column_name = 'share_location'
  ) THEN
    ALTER TABLE responses ADD COLUMN share_location boolean DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'responses' AND column_name = 'location_timer'
  ) THEN
    ALTER TABLE responses ADD COLUMN location_timer text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'responses' AND column_name = 'release_ticket'
  ) THEN
    ALTER TABLE responses ADD COLUMN release_ticket boolean DEFAULT false;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'events' AND column_name = 'has_tickets'
  ) THEN
    ALTER TABLE events ADD COLUMN has_tickets boolean DEFAULT false;
  END IF;
END $$;
