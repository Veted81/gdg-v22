/*
  # Fix Function Search Path Security

  This migration fixes the "Function Search Path Mutable" security warnings
  by adding `SET search_path = ''` to all functions and fully qualifying
  table references with their schema names.

  ## Functions Fixed:
  1. `handle_new_user()` - Trigger for creating profile on user signup
  2. `check_username_available()` - Check if username is available
  3. `get_profile_by_username()` - Get profile by username lookup
  4. `search_users_by_username()` - Search users by username
  5. `check_mutual_contact()` - Check if contact relationship is mutual
  6. `update_mutual_status()` - Trigger to update mutual status on insert
  7. `update_mutual_on_delete()` - Trigger to update mutual status on delete

  ## Security Changes:
  - All functions now have `SET search_path = ''` in their declaration
  - All table references are fully qualified with `public.` schema prefix
  - This prevents search path manipulation attacks
*/

-- Fix handle_new_user function
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', 'Anonymous User'),
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$;

-- Fix check_username_available function
CREATE OR REPLACE FUNCTION public.check_username_available(desired_username text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE username = lower(desired_username)
  );
END;
$$;

-- Fix get_profile_by_username function
CREATE OR REPLACE FUNCTION public.get_profile_by_username(lookup_username text)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT p.id, p.username, p.display_name, p.avatar_url
  FROM public.profiles p
  WHERE p.username = lower(lookup_username);
END;
$$;

-- Fix search_users_by_username function
CREATE OR REPLACE FUNCTION public.search_users_by_username(search_term text, exclude_user_id uuid)
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN QUERY
  SELECT p.id, p.username, p.display_name, p.avatar_url
  FROM public.profiles p
  WHERE p.username ILIKE '%' || lower(search_term) || '%'
    AND p.id != exclude_user_id
    AND p.username IS NOT NULL
  LIMIT 10;
END;
$$;

-- Fix check_mutual_contact function
CREATE OR REPLACE FUNCTION public.check_mutual_contact(check_user_id uuid, check_contact_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.contacts 
    WHERE user_id = check_contact_id 
    AND contact_id = check_user_id
  );
END;
$$;

-- Fix update_mutual_status trigger function
CREATE OR REPLACE FUNCTION public.update_mutual_status()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.contacts 
    WHERE user_id = NEW.contact_id 
    AND contact_id = NEW.user_id
  ) THEN
    NEW.is_mutual := true;
    UPDATE public.contacts 
    SET is_mutual = true 
    WHERE user_id = NEW.contact_id 
    AND contact_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

-- Fix update_mutual_on_delete trigger function
CREATE OR REPLACE FUNCTION public.update_mutual_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.contacts 
  SET is_mutual = false 
  WHERE user_id = OLD.contact_id 
  AND contact_id = OLD.user_id;
  RETURN OLD;
END;
$$;
