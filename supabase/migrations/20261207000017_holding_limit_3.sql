-- One player may hold at most 3 % of a club's shares (was 5 %), owner's decision 2026-12-07.
update public.market_config set value = '0.03', note = 'one player ≤ 3 % of the club''s shares' where key = 'holding_max_share';
