/*
  # Add Username to Profiles

  1. Changes to Existing Tables
    - `profiles.username` (text, unique) - Unique username like @eliasgdg
    - Format: 3-30 chars, lowercase letters, numbers, underscores only

  2. Security
    - Add policy for checking username availability (public read for username lookup)
    - Maintain existing RLS policies

  3. Notes
    - Username must be unique across all users
    - Minimum 3 characters, maximum 30
    - Only lowercase letters, numbers, and underscores allowed
*/

-- Add username column to profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'username'
  ) THEN
    ALTER TABLE profiles ADD COLUMN username text UNIQUE;
  END IF;
END $$;

-- Add check constraint for username format
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.constraint_column_usage
    WHERE table_name = 'profiles' AND constraint_name = 'username_format'
  ) THEN
    ALTER TABLE profiles ADD CONSTRAINT username_format 
      CHECK (username IS NULL OR (
        length(username) >= 3 AND 
        length(username) <= 30 AND 
        username ~ '^[a-z0-9_]+$'
      ));
  END IF;
END $$;

-- Create index for faster username lookups
CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);

-- Policy to allow checking if username exists (for validation)
DROP POLICY IF EXISTS "Anyone can check username availability" ON profiles;
CREATE POLICY "Anyone can check username availability"
  ON profiles FOR SELECT
  TO authenticated
  USING (true);

-- Function to check username availability
CREATE OR REPLACE FUNCTION check_username_available(desired_username text)
RETURNS boolean AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM profiles WHERE username = lower(desired_username)
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get profile by username
CREATE OR REPLACE FUNCTION get_profile_by_username(lookup_username text)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text
) AS $$
BEGIN
  RETURN QUERY
  SELECT p.id, p.username, p.display_name, p.avatar_url
  FROM profiles p
  WHERE p.username = lower(lookup_username);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;