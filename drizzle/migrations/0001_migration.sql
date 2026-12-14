create policy "insert own deposit" on public.deposits for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
create policy "admin deposits update" on public.deposits for update to authenticated using (public.has_role(auth.uid(),'admin'));
grant update on public.deposits to authenticated;