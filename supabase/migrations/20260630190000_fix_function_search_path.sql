-- Pin search_path on SECURITY DEFINER functions.
-- Without it, signup failed with "relation \"profiles\" does not exist"
-- because handle_new_user() couldn't resolve the unqualified table name.
ALTER FUNCTION public.handle_new_user() SET search_path = public;
ALTER FUNCTION public.is_admin() SET search_path = public;
ALTER FUNCTION public.increment_credit(user_id uuid, amount numeric) SET search_path = public;
