DROP POLICY IF EXISTS "insert own deposit" ON public.deposits;
REVOKE INSERT ON public.deposits FROM authenticated;
REVOKE INSERT ON public.deposits FROM anon;
ALTER TABLE public.deposits
  ADD CONSTRAINT deposits_amount_pos CHECK (amount > 0) NOT VALID,
  ADD CONSTRAINT deposits_method_chk CHECK (method IN ('bkash','nagad','rocket','upay','nagorikpay')) NOT VALID;
CREATE UNIQUE INDEX IF NOT EXISTS deposits_method_trx_uniq ON public.deposits (method, lower(trx_id)) WHERE trx_id IS NOT NULL;