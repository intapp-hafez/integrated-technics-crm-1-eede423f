-- Lock user creation at the database level so ONLY accounts created via the
-- superadmin-only `admin-users` edge function (which sets app_metadata.created_by_superadmin = true)
-- can be inserted into auth.users. Any public /auth/v1/signup attempt is rolled back.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE((new.raw_app_meta_data->>'created_by_superadmin')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Public signup is disabled. Only superadmin can create user accounts.';
  END IF;

  INSERT INTO public.profiles (user_id, full_name_en, email)
  VALUES (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    new.email
  )
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, 'employee')
  ON CONFLICT DO NOTHING;

  RETURN new;
END;
$$;
