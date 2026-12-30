-- Vision — Personalized HTML Reference Guide per Goal
-- Author: saulgabriel
--
-- Execute this migration in Supabase SQL Editor.

alter table public.vision_goals
  add column if not exists reference_html text;
