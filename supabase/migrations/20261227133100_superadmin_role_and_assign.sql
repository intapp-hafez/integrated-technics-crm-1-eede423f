-- Step 2: Update role helpers, promote admin@intapp.com to superadmin,
-- and restrict Settings & Security tables to superadmin only.

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND (
        role = _role
        OR (_role = 'admin'::public.app_role AND role = 'superadmin'::public.app_role)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.current_role_of(_user_id uuid)
RETURNS public.app_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
  ORDER BY CASE role
    WHEN 'superadmin' THEN 0
    WHEN 'admin' THEN 1
    WHEN 'manager' THEN 2
    WHEN 'finance' THEN 3
    WHEN 'presales' THEN 4
    WHEN 'hr' THEN 5
    WHEN 'employee' THEN 6
    ELSE 99
  END
  LIMIT 1;
$$;

-- Promote admin@intapp.com to superadmin
DO $$
DECLARE
  v_uid uuid;
BEGIN
  SELECT id INTO v_uid FROM auth.users WHERE lower(email) = 'admin@intapp.com' LIMIT 1;
  IF v_uid IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = v_uid AND role = 'admin'::public.app_role;
    INSERT INTO public.user_roles (user_id, role)
    VALUES (v_uid, 'superadmin'::public.app_role)
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- Restrict Security Center & System Settings tables to superadmin
DO $$
BEGIN
  IF to_regclass('public.security_audit_logs') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admins can view audit logs" ON public.security_audit_logs';
    EXECUTE $p$
      CREATE POLICY "Superadmins can view audit logs"
        ON public.security_audit_logs FOR SELECT TO authenticated
        USING (public.has_role(auth.uid(), 'superadmin'::public.app_role))
    $p$;
  END IF;

  IF to_regclass('public.security_events') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admins can manage security events" ON public.security_events';
    EXECUTE $p$
      CREATE POLICY "Superadmins can manage security events"
        ON public.security_events FOR ALL TO authenticated
        USING (public.has_role(auth.uid(), 'superadmin'::public.app_role))
        WITH CHECK (public.has_role(auth.uid(), 'superadmin'::public.app_role))
    $p$;
  END IF;

  IF to_regclass('public.security_scan_runs') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admins can manage security scan runs" ON public.security_scan_runs';
    EXECUTE $p$
      CREATE POLICY "Superadmins can manage security scan runs"
        ON public.security_scan_runs FOR ALL TO authenticated
        USING (public.has_role(auth.uid(), 'superadmin'::public.app_role))
        WITH CHECK (public.has_role(auth.uid(), 'superadmin'::public.app_role))
    $p$;
  END IF;
END $$;
