COMMENT ON FUNCTION public.place_order_telegram(uuid,text,integer,numeric,text,text,text,uuid) IS 'DEPRECATED: replaced by place_order_telegram_v2 with text product id';

CREATE OR REPLACE FUNCTION public.place_order_telegram_v2(_user uuid,_name text,_likes int,_price numeric,_uid text,_nick text,_category text,_product text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE oid bigint; BEGIN
 INSERT INTO public.orders(user_id,package_name,likes,price,player_uid,nickname,status,category_name,product_id)
 VALUES(_user,_name,_likes,_price,_uid,_nick,'processing',_category,NULLIF(_product,'')::uuid) RETURNING id INTO oid;
 RETURN oid; END $$;

REVOKE ALL ON FUNCTION public.place_order_telegram_v2(uuid,text,integer,numeric,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order_telegram_v2(uuid,text,integer,numeric,text,text,text,text) TO service_role;