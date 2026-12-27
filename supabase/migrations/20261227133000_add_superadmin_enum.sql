-- Step 1: Add 'superadmin' to public.app_role enum.
-- Run this statement first (PostgreSQL requires COMMIT before using a newly added enum value).
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'superadmin';
