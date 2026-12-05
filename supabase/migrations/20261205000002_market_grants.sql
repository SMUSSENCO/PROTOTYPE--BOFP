-- Tighten the API surface after the security advisor run:
-- trading needs a signed-in user; market data (book, quotes, top holders, candles) stays public on purpose.
alter function public.fee_of(int, int) set search_path = '';
alter function public._is_admin() set search_path = '';
revoke execute on function public.place_order(int, text, text, int, int, uuid) from public, anon;
revoke execute on function public.cancel_orders(bigint[], uuid) from public, anon;
revoke execute on function public.current_account() from public, anon;
revoke execute on function public.treasury_id() from public, anon, authenticated;
grant execute on function public.place_order(int, text, text, int, int, uuid), public.cancel_orders(bigint[], uuid), public.current_account() to authenticated;
grant execute on function public.candles(int, interval, timestamptz) to anon, authenticated;
