-- Fix RLS policies that checked user_roles.role directly for 'admin' without 'superadmin'
-- Uses public.has_role(auth.uid(), 'admin'::public.app_role) which returns true for both 'admin' and 'superadmin'.

-- 1. lead_catalog_items
DO $$
BEGIN
  IF to_regclass('public.lead_catalog_items') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow insert access to admins managers employees" ON public.lead_catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow insert access to admins managers employees" ON public.lead_catalog_items
        FOR INSERT TO authenticated
        WITH CHECK (
          public.has_role(auth.uid(), 'admin'::public.app_role)
          OR public.has_role(auth.uid(), 'manager'::public.app_role)
          OR public.has_role(auth.uid(), 'employee'::public.app_role)
        )
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow update access to admins managers employees" ON public.lead_catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow update access to admins managers employees" ON public.lead_catalog_items
        FOR UPDATE TO authenticated
        USING (
          public.has_role(auth.uid(), 'admin'::public.app_role)
          OR public.has_role(auth.uid(), 'manager'::public.app_role)
          OR public.has_role(auth.uid(), 'employee'::public.app_role)
        )
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow delete access to admins managers employees" ON public.lead_catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow delete access to admins managers employees" ON public.lead_catalog_items
        FOR DELETE TO authenticated
        USING (
          public.has_role(auth.uid(), 'admin'::public.app_role)
          OR public.has_role(auth.uid(), 'manager'::public.app_role)
          OR public.has_role(auth.uid(), 'employee'::public.app_role)
        )
    $p$;
  END IF;
END $$;

-- 2. catalog_items & catalog_categories
DO $$
BEGIN
  IF to_regclass('public.catalog_items') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow insert access to admins and managers" ON public.catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow insert access to admins and managers" ON public.catalog_items
        FOR INSERT TO authenticated
        WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow update access to admins and managers" ON public.catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow update access to admins and managers" ON public.catalog_items
        FOR UPDATE TO authenticated
        USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow delete access to admins and managers" ON public.catalog_items';
    EXECUTE $p$
      CREATE POLICY "Allow delete access to admins and managers" ON public.catalog_items
        FOR DELETE TO authenticated
        USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;
  END IF;

  IF to_regclass('public.catalog_categories') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Allow insert access to admins and managers" ON public.catalog_categories';
    EXECUTE $p$
      CREATE POLICY "Allow insert access to admins and managers" ON public.catalog_categories
        FOR INSERT TO authenticated
        WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow update access to admins and managers" ON public.catalog_categories';
    EXECUTE $p$
      CREATE POLICY "Allow update access to admins and managers" ON public.catalog_categories
        FOR UPDATE TO authenticated
        USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;

    EXECUTE 'DROP POLICY IF EXISTS "Allow delete access to admins and managers" ON public.catalog_categories';
    EXECUTE $p$
      CREATE POLICY "Allow delete access to admins and managers" ON public.catalog_categories
        FOR DELETE TO authenticated
        USING (public.has_role(auth.uid(), 'admin'::public.app_role) OR public.has_role(auth.uid(), 'manager'::public.app_role))
    $p$;
  END IF;
END $$;

-- 3. registered_accounts & consultants
DO $$
BEGIN
  IF to_regclass('public.registered_accounts') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "registered_accounts_insert" ON public.registered_accounts';
    EXECUTE 'CREATE POLICY "registered_accounts_insert" ON public.registered_accounts FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), ''admin''::public.app_role))';
    EXECUTE 'DROP POLICY IF EXISTS "registered_accounts_update" ON public.registered_accounts';
    EXECUTE 'CREATE POLICY "registered_accounts_update" ON public.registered_accounts FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role))';
    EXECUTE 'DROP POLICY IF EXISTS "registered_accounts_delete" ON public.registered_accounts';
    EXECUTE 'CREATE POLICY "registered_accounts_delete" ON public.registered_accounts FOR DELETE TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role))';
  END IF;

  IF to_regclass('public.consultants') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "consultants_insert" ON public.consultants';
    EXECUTE 'CREATE POLICY "consultants_insert" ON public.consultants FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), ''admin''::public.app_role))';
    EXECUTE 'DROP POLICY IF EXISTS "consultants_update" ON public.consultants';
    EXECUTE 'CREATE POLICY "consultants_update" ON public.consultants FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role))';
    EXECUTE 'DROP POLICY IF EXISTS "consultants_delete" ON public.consultants';
    EXECUTE 'CREATE POLICY "consultants_delete" ON public.consultants FOR DELETE TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role))';
  END IF;
END $$;

-- 4. kpi_evaluations
DO $$
BEGIN
  IF to_regclass('public.kpi_evaluations') IS NOT NULL THEN
    EXECUTE 'DROP POLICY IF EXISTS "Admins and managers can insert kpi_evaluations" ON public.kpi_evaluations';
    EXECUTE 'CREATE POLICY "Admins and managers can insert kpi_evaluations" ON public.kpi_evaluations FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), ''admin''::public.app_role) OR public.has_role(auth.uid(), ''manager''::public.app_role))';
    EXECUTE 'DROP POLICY IF EXISTS "Admins and managers can update kpi_evaluations" ON public.kpi_evaluations';
    EXECUTE 'CREATE POLICY "Admins and managers can update kpi_evaluations" ON public.kpi_evaluations FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), ''admin''::public.app_role) OR public.has_role(auth.uid(), ''manager''::public.app_role))';
  END IF;
END $$;
