-- Add optional salaryDayOfMonth (1-31) for Payday Split Checklist Auto-Pilot
ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "salaryDayOfMonth" INTEGER;
