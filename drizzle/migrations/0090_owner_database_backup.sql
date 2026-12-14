CREATE OR REPLACE FUNCTION public.export_shop_backup()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
SET statement_timeout = '30s'
AS $$
DECLARE t record; rows_json jsonb; tables_json jsonb := '{}'::jsonb; metadata_json jsonb := '{}'::jsonb;
BEGIN
  FOR t IN SELECT c.oid, c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relispartition
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')
    ORDER BY c.relname
  LOOP
    EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) FROM public.%I x', t.relname) INTO rows_json;
    tables_json := tables_json || jsonb_build_object(t.relname, rows_json);
    metadata_json := metadata_json || jsonb_build_object(t.relname, jsonb_build_object(
      'columns', (SELECT jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),'generated',a.attgenerated,'identity',a.attidentity) ORDER BY a.attnum) FROM pg_attribute a WHERE a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped),
      'primary_key', COALESCE((SELECT jsonb_agg(a.attname ORDER BY k.ord) FROM pg_constraint p CROSS JOIN LATERAL unnest(p.conkey) WITH ORDINALITY k(num,ord) JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum=k.num WHERE p.conrelid=t.oid AND p.contype='p'),'[]'::jsonb),
      'dependencies', COALESCE((SELECT jsonb_agg(DISTINCT r.relname) FROM pg_constraint f JOIN pg_class r ON r.oid=f.confrelid JOIN pg_namespace n ON n.oid=r.relnamespace WHERE f.conrelid=t.oid AND f.contype='f' AND n.nspname='public' AND r.oid<>t.oid),'[]'::jsonb)
    ));
    IF pg_column_size(tables_json) > 40000000 THEN RAISE EXCEPTION 'Backup too large for bot; use a native database export'; END IF;
  END LOOP;
  RETURN jsonb_build_object('tables',tables_json,'metadata',metadata_json,'snapshot_at',statement_timestamp());
END;
$$;
REVOKE ALL ON FUNCTION public.export_shop_backup() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.export_shop_backup() TO service_role;