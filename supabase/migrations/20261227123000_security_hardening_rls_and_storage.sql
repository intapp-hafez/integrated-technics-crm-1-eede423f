-- Security Hardening Migration (RLS, Audit Integrity, and Storage Bucket Lockdown)
-- Idempotent & safe even if some optional tables haven't been created in the target DB.

-- 1. Remove anonymous read access on activities_monitoring_settings & notification_templates
DO $$
BEGIN
  IF to_regclass('public.activities_monitoring_settings') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow anon read access to activities_monitoring_settings" ON public.activities_monitoring_settings';
  END IF;
  IF to_regclass('public.notification_templates') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow anon read access to notification_templates" ON public.notification_templates';
  END IF;
END $$;

-- 2. Restrict registered_accounts SELECT to authenticated users only
DO $$
BEGIN
  IF to_regclass('public.registered_accounts') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "registered_accounts_select" ON public.registered_accounts';
    EXECUTE 'CREATE POLICY "registered_accounts_select" ON public.registered_accounts FOR SELECT TO authenticated USING (true)';
  END IF;
END $$;

-- 3. Enable RLS on sys_locations & sys_nationalities (previously missing)
DO $$
BEGIN
  IF to_regclass('public.sys_locations') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.sys_locations ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "sys_locations_select_auth" ON public.sys_locations';
    EXECUTE 'CREATE POLICY "sys_locations_select_auth" ON public.sys_locations FOR SELECT TO authenticated USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS "sys_locations_admin_write" ON public.sys_locations';
    EXECUTE $p$
      CREATE POLICY "sys_locations_admin_write" ON public.sys_locations
        FOR ALL TO authenticated
        USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
        WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
    $p$;
  END IF;

  IF to_regclass('public.sys_nationalities') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE public.sys_nationalities ENABLE ROW LEVEL SECURITY';
    EXECUTE 'DROP POLICY IF EXISTS "sys_nationalities_select_auth" ON public.sys_nationalities';
    EXECUTE 'CREATE POLICY "sys_nationalities_select_auth" ON public.sys_nationalities FOR SELECT TO authenticated USING (true)';
    EXECUTE 'DROP POLICY IF EXISTS "sys_nationalities_admin_write" ON public.sys_nationalities';
    EXECUTE $p$
      CREATE POLICY "sys_nationalities_admin_write" ON public.sys_nationalities
        FOR ALL TO authenticated
        USING (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
        WITH CHECK (EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin'))
    $p$;
  END IF;
END $$;

-- 4. Prevent history actor_id spoofing on INSERT
DO $$
BEGIN
  IF to_regclass('public.history') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "history_insert_all" ON public.history';
    EXECUTE 'CREATE POLICY "history_insert_all" ON public.history FOR INSERT TO authenticated WITH CHECK (actor_id IS NULL OR actor_id = auth.uid())';
  END IF;
END $$;

-- 5. Restrict kpi_evaluations SELECT to the evaluated employee or admin/manager/hr
DO $$
BEGIN
  IF to_regclass('public.kpi_evaluations') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "kpi_evaluations_select_authenticated" ON public.kpi_evaluations';
    EXECUTE $p$
      CREATE POLICY "kpi_evaluations_select_authenticated" ON public.kpi_evaluations
        FOR SELECT TO authenticated
        USING (
          employee_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.user_roles
            WHERE user_id = auth.uid() AND role IN ('admin', 'manager', 'hr')
          )
        )
    $p$;
  END IF;
END $$;

-- 6. Harden lead-attachments storage bucket (size limit, MIME allowlist, restrict UPDATE/DELETE)
UPDATE storage.buckets
SET
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
WHERE id = 'lead-attachments';

DROP POLICY IF EXISTS "Auth Update" ON storage.objects;
DROP POLICY IF EXISTS "Auth Delete" ON storage.objects;
DROP POLICY IF EXISTS "lead-attachments: owner or admin update" ON storage.objects;
CREATE POLICY "lead-attachments: owner or admin update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'lead-attachments'
    AND (
      owner = auth.uid()
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'manager'))
    )
  );

DROP POLICY IF EXISTS "lead-attachments: owner or admin delete" ON storage.objects;
CREATE POLICY "lead-attachments: owner or admin delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'lead-attachments'
    AND (
      owner = auth.uid()
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role IN ('admin', 'manager'))
    )
  );

-- 7. Restrict avatars bucket UPDATE/DELETE to owner or admin
DROP POLICY IF EXISTS "Avatars Auth Update" ON storage.objects;
CREATE POLICY "Avatars Auth Update" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      owner = auth.uid()
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
    )
  );

DROP POLICY IF EXISTS "Avatars Auth Delete" ON storage.objects;
CREATE POLICY "Avatars Auth Delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (
      owner = auth.uid()
      OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin')
    )
  );
