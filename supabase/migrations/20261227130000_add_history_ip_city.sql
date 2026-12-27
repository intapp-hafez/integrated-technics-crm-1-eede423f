-- Add IP address and City tracking columns to history & security_audit_logs
DO $$
BEGIN
  IF to_regclass('public.history') IS NOT NULL THEN
    ALTER TABLE public.history ADD COLUMN IF NOT EXISTS ip_address text NULL;
    ALTER TABLE public.history ADD COLUMN IF NOT EXISTS city text NULL;
  END IF;

  IF to_regclass('public.security_audit_logs') IS NOT NULL THEN
    ALTER TABLE public.security_audit_logs ADD COLUMN IF NOT EXISTS city text NULL;
  END IF;
END $$;
