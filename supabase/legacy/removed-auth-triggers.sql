-- 2026-12-11 tarihinde EngMan Supabase projesinden kaldırıldı (migration: drop_legacy_auth_triggers).
-- Neden: auto_confirm_new_users her kaydı e-posta onayı olmadan onaylıyordu;
-- handle_new_user eski user_profiles / user_streaks tablolarına yazıyordu.
-- Geri kurmak gerekirse bu dosyayı SQL Editor'da çalıştır.

CREATE OR REPLACE FUNCTION public.auto_confirm_new_users()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    NEW.email_confirmed_at = COALESCE(NEW.email_confirmed_at, NOW());
    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
    INSERT INTO public.user_profiles (user_id, display_name, avatar_url)
    VALUES (
        new.id,
        COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
        new.raw_user_meta_data->>'avatar_url'
    );
    INSERT INTO public.user_streaks (user_id, current_streak, longest_streak)
    VALUES (new.id, 1, 1);
    RETURN NEW;
END;
$function$;

CREATE TRIGGER on_auth_user_before_insert BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION auto_confirm_new_users();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();
