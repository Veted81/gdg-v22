/*
  # Create Contacts/Friends System

  1. New Tables
    - `contacts`
      - `id` (uuid, primary key) - Unique contact relationship ID
      - `user_id` (uuid) - The user who added the contact
      - `contact_id` (uuid) - The contact being added (references profiles)
      - `priority` (text) - Priority level: 'high', 'medium', 'low'
      - `is_mutual` (boolean) - Whether contact added user back
      - `created_at` (timestamptz) - When contact was added

  2. Security
    - Enable RLS on contacts table
    - Users can only manage their own contacts
    - Users can view if they are someone's contact (for mutual detection)

  3. Notes
    - Unique constraint prevents duplicate contacts
    - Priority colors: high=green, medium=yellow, low=red
*/

-- Create contacts table
CREATE TABLE IF NOT EXISTS contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contact_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  is_mutual boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, contact_id)
);

-- Create indexes for faster lookups
CREATE INDEX IF NOT EXISTS idx_contacts_user_id ON contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_contact_id ON contacts(contact_id);
CREATE INDEX IF NOT EXISTS idx_contacts_priority ON contacts(priority);

-- Enable RLS
ALTER TABLE contacts ENABLE ROW LEVEL SECURITY;

-- Users can view their own contacts
CREATE POLICY "Users can view own contacts"
  ON contacts FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Users can view if they are someone's contact (for mutual detection)
CREATE POLICY "Users can see if they are a contact"
  ON contacts FOR SELECT
  TO authenticated
  USING (auth.uid() = contact_id);

-- Users can add contacts
CREATE POLICY "Users can add contacts"
  ON contacts FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Users can update their own contacts
CREATE POLICY "Users can update own contacts"
  ON contacts FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Users can delete their own contacts
CREATE POLICY "Users can delete own contacts"
  ON contacts FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Function to search users by username
CREATE OR REPLACE FUNCTION search_users_by_username(search_term text, exclude_user_id uuid)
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
  WHERE p.username ILIKE '%' || lower(search_term) || '%'
    AND p.id != exclude_user_id
    AND p.username IS NOT NULL
  LIMIT 10;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if contact is mutual
CREATE OR REPLACE FUNCTION check_mutual_contact(check_user_id uuid, check_contact_id uuid)
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM contacts 
    WHERE user_id = check_contact_id 
    AND contact_id = check_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Trigger to update mutual status when contact is added
CREATE OR REPLACE FUNCTION update_mutual_status()
RETURNS trigger AS $$
BEGIN
  -- Check if the other person has added this user as contact
  IF EXISTS (
    SELECT 1 FROM contacts 
    WHERE user_id = NEW.contact_id 
    AND contact_id = NEW.user_id
  ) THEN
    -- Update new contact as mutual
    NEW.is_mutual := true;
    -- Update the other contact as mutual too
    UPDATE contacts 
    SET is_mutual = true 
    WHERE user_id = NEW.contact_id 
    AND contact_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_contact_added ON contacts;
CREATE TRIGGER on_contact_added
  BEFORE INSERT ON contacts
  FOR EACH ROW EXECUTE FUNCTION update_mutual_status();

-- Trigger to update mutual status when contact is removed
CREATE OR REPLACE FUNCTION update_mutual_on_delete()
RETURNS trigger AS $$
BEGIN
  -- Update the other contact to not mutual
  UPDATE contacts 
  SET is_mutual = false 
  WHERE user_id = OLD.contact_id 
  AND contact_id = OLD.user_id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_contact_deleted ON contacts;
CREATE TRIGGER on_contact_deleted
  BEFORE DELETE ON contacts
  FOR EACH ROW EXECUTE FUNCTION update_mutual_on_delete();