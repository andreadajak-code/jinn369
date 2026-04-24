
-- Credit balances (one row per user)
CREATE TABLE public.credit_balances (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance INTEGER NOT NULL DEFAULT 0,
  lifetime_purchased INTEGER NOT NULL DEFAULT 0,
  lifetime_spent INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Ledger of every credit change
CREATE TABLE public.credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_credit_ledger_user ON public.credit_ledger(user_id, created_at DESC);

-- One-time credit packs
CREATE TABLE public.credit_packs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  credits INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  badge TEXT,
  sort_order INTEGER DEFAULT 0,
  is_visible BOOLEAN DEFAULT true,
  stripe_price_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Subscription plans
CREATE TABLE public.credit_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  monthly_credits INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'EUR',
  badge TEXT,
  sort_order INTEGER DEFAULT 0,
  is_visible BOOLEAN DEFAULT true,
  stripe_price_id TEXT,
  features JSONB DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- User subscriptions
CREATE TABLE public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id UUID NOT NULL REFERENCES public.credit_plans(id),
  status TEXT NOT NULL DEFAULT 'active',
  stripe_subscription_id TEXT,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_subscriptions_user ON public.subscriptions(user_id);

-- Guest usage tracking (server-side, hashed fingerprint+ip)
CREATE TABLE public.guest_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identifier_hash TEXT NOT NULL UNIQUE,
  generations_used INTEGER NOT NULL DEFAULT 0,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_guest_usage_hash ON public.guest_usage(identifier_hash);

-- Generation log (per user, for analytics)
CREATE TABLE public.generations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  guest_hash TEXT,
  model TEXT NOT NULL,
  style TEXT,
  prompt TEXT,
  credits_cost INTEGER NOT NULL DEFAULT 0,
  success BOOLEAN NOT NULL DEFAULT true,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_generations_user ON public.generations(user_id, created_at DESC);
CREATE INDEX idx_generations_created ON public.generations(created_at DESC);

-- App config (key/value store admin can edit)
CREATE TABLE public.app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed default config
INSERT INTO public.app_config (key, value, description) VALUES
  ('guest_free_generations', '1'::jsonb, 'Number of free generations a guest gets before signup'),
  ('signup_bonus_credits', '10'::jsonb, 'Credits granted when a user signs up'),
  ('default_model', '"gpt-image-1"'::jsonb, 'Default image model for new generations'),
  ('model_costs', '{"gpt-image-1":5,"gpt-image-2":1,"nano-banana":1,"nano-banana-pro":8}'::jsonb, 'Credits cost per model');

-- Seed credit packs
INSERT INTO public.credit_packs (slug, name, description, credits, price_cents, badge, sort_order) VALUES
  ('ember', 'Ember', '120 credits — perfect for casual creators', 120, 299, NULL, 1),
  ('flame', 'Flame', '500 credits — best value for hobbyists', 500, 999, 'Popular', 2),
  ('inferno', 'Inferno', '1500 credits — power-user pack', 1500, 2499, 'Best deal', 3);

-- Seed plans
INSERT INTO public.credit_plans (slug, name, description, monthly_credits, price_cents, badge, sort_order, features) VALUES
  ('spark', 'Spark', 'Get going monthly', 250, 499, NULL, 1,
    '["250 credits / month", "All styles unlocked", "Standard quality"]'::jsonb),
  ('mystic', 'Mystic', 'For serious wishmakers', 900, 1499, 'Popular', 2,
    '["900 credits / month", "All styles unlocked", "Priority generation", "High quality models"]'::jsonb),
  ('sultan', 'Sultan', 'Ultimate creative power', 3000, 3999, NULL, 3,
    '["3000 credits / month", "Everything in Mystic", "4K Nano Banana Pro access", "Early access to new models"]'::jsonb);

-- RLS
ALTER TABLE public.credit_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_packs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guest_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.generations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

-- credit_balances
CREATE POLICY "Users view own balance" ON public.credit_balances
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins manage balances" ON public.credit_balances
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- credit_ledger
CREATE POLICY "Users view own ledger" ON public.credit_ledger
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins manage ledger" ON public.credit_ledger
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- credit_packs (public read)
CREATE POLICY "Anyone reads visible packs" ON public.credit_packs
  FOR SELECT USING (is_visible = true);
CREATE POLICY "Admins manage packs" ON public.credit_packs
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- credit_plans (public read)
CREATE POLICY "Anyone reads visible plans" ON public.credit_plans
  FOR SELECT USING (is_visible = true);
CREATE POLICY "Admins manage plans" ON public.credit_plans
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- subscriptions
CREATE POLICY "Users view own subscription" ON public.subscriptions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins manage subscriptions" ON public.subscriptions
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- guest_usage (admin only - service role bypasses RLS)
CREATE POLICY "Admins view guest usage" ON public.guest_usage
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));

-- generations
CREATE POLICY "Users view own generations" ON public.generations
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins view all generations" ON public.generations
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'));

-- app_config (public read, admin write)
CREATE POLICY "Anyone reads app config" ON public.app_config
  FOR SELECT USING (true);
CREATE POLICY "Admins manage app config" ON public.app_config
  FOR ALL TO authenticated USING (has_role(auth.uid(), 'admin'));

-- Atomic credit consumption function (security definer)
CREATE OR REPLACE FUNCTION public.consume_credits(
  _user_id UUID,
  _amount INTEGER,
  _reason TEXT,
  _metadata JSONB DEFAULT '{}'::jsonb
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_balance INTEGER;
BEGIN
  SELECT balance INTO current_balance FROM public.credit_balances WHERE user_id = _user_id FOR UPDATE;
  IF current_balance IS NULL THEN
    INSERT INTO public.credit_balances (user_id, balance) VALUES (_user_id, 0);
    current_balance := 0;
  END IF;
  IF current_balance < _amount THEN
    RETURN false;
  END IF;
  UPDATE public.credit_balances
    SET balance = balance - _amount,
        lifetime_spent = lifetime_spent + _amount,
        updated_at = now()
    WHERE user_id = _user_id;
  INSERT INTO public.credit_ledger (user_id, delta, reason, metadata)
    VALUES (_user_id, -_amount, _reason, _metadata);
  RETURN true;
END;
$$;

-- Grant credits function (service-role + admin)
CREATE OR REPLACE FUNCTION public.grant_credits(
  _user_id UUID,
  _amount INTEGER,
  _reason TEXT,
  _metadata JSONB DEFAULT '{}'::jsonb
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.credit_balances (user_id, balance, lifetime_purchased)
    VALUES (_user_id, _amount, GREATEST(_amount, 0))
    ON CONFLICT (user_id) DO UPDATE
      SET balance = credit_balances.balance + _amount,
          lifetime_purchased = credit_balances.lifetime_purchased + GREATEST(_amount, 0),
          updated_at = now();
  INSERT INTO public.credit_ledger (user_id, delta, reason, metadata)
    VALUES (_user_id, _amount, _reason, _metadata);
END;
$$;

-- Trigger: grant signup bonus + create balance row when user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user_credits()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bonus INTEGER;
BEGIN
  SELECT (value::text)::integer INTO bonus FROM public.app_config WHERE key = 'signup_bonus_credits';
  bonus := COALESCE(bonus, 10);
  PERFORM public.grant_credits(NEW.id, bonus, 'signup_bonus', '{}'::jsonb);
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created_credits
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user_credits();

-- Admin RPC: list users with credit info
CREATE OR REPLACE FUNCTION public.admin_list_users_full()
RETURNS TABLE(
  id UUID,
  email TEXT,
  full_name TEXT,
  created_at TIMESTAMPTZ,
  roles TEXT[],
  balance INTEGER,
  lifetime_spent INTEGER,
  plan_name TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    u.id,
    u.email::text,
    p.full_name,
    u.created_at,
    COALESCE(array_agg(DISTINCT ur.role::text) FILTER (WHERE ur.role IS NOT NULL), '{}'),
    COALESCE(cb.balance, 0),
    COALESCE(cb.lifetime_spent, 0),
    cp.name
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  LEFT JOIN public.user_roles ur ON ur.user_id = u.id
  LEFT JOIN public.credit_balances cb ON cb.user_id = u.id
  LEFT JOIN public.subscriptions s ON s.user_id = u.id AND s.status = 'active'
  LEFT JOIN public.credit_plans cp ON cp.id = s.plan_id
  WHERE has_role(auth.uid(), 'admin')
  GROUP BY u.id, u.email, p.full_name, u.created_at, cb.balance, cb.lifetime_spent, cp.name
  ORDER BY u.created_at DESC
$$;

-- Admin RPC: adjust credits
CREATE OR REPLACE FUNCTION public.admin_adjust_credits(
  _user_id UUID,
  _delta INTEGER,
  _reason TEXT
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  PERFORM public.grant_credits(_user_id, _delta, 'admin_adjust:' || _reason,
    jsonb_build_object('admin_id', auth.uid()));
END;
$$;
