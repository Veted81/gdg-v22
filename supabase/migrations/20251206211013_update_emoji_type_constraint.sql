/*
  # Update emoji_type constraint

  1. Changes
    - Drop the existing CHECK constraint on events.emoji_type
    - This allows any string value for emoji_type to support the new emoji wall categories
    - The constraint was previously limiting emoji_type to: 'social', 'work', 'serious', 'emergency'

  2. Reason
    - The new emoji wall has many more categories (sports, health, travel, leisure, traffic, etc.)
    - We need flexibility to store any emoji type value
*/

DO $$
BEGIN
  -- Drop the constraint if it exists
  IF EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'events_emoji_type_check'
  ) THEN
    ALTER TABLE events DROP CONSTRAINT events_emoji_type_check;
  END IF;
END $$;
