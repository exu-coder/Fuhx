CREATE OR REPLACE FUNCTION public.complete_manual_order(_id bigint, _ok boolean, _code text DEFAULT '') RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o public.orders;
BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'FORBIDDEN'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=_id AND status='processing' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Order already handled or unavailable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.packages p JOIN public.categories c ON c.id=p.category_id WHERE p.id=o.product_id AND c.fulfillment='manual') THEN RAISE EXCEPTION 'Not a manual order'; END IF;
 IF _ok AND length(trim(_code))>0 THEN
 INSERT INTO public.order_deliveries(order_id,user_id,code) VALUES(o.id,o.user_id,trim(_code));
 END IF;
 PERFORM public.finish_order(_id,_ok,CASE WHEN _ok THEN 'Delivered by shop' ELSE 'Refunded by shop' END);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_manual_order(bigint,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_manual_order(bigint,boolean,text) TO authenticated,service_role;