-- Correctif : sur Supabase, l'extension pgcrypto (crypt/gen_salt) est installée
-- dans le schéma `extensions`. Les fonctions PIN avaient `search_path = public`
-- et ne pouvaient donc pas appeler crypt()/gen_salt() : impossible de définir ou
-- vérifier le code PIN. On garantit la présence de pgcrypto et on ajoute le
-- schéma `extensions` au search_path des fonctions concernées.

create extension if not exists pgcrypto;

alter function public.set_clinic_pin(text, text) set search_path = public, extensions;
alter function public.reset_clinic_pin(text) set search_path = public, extensions;
alter function public.verify_clinic_pin(text) set search_path = public, extensions;
