-- Keep direct-message read receipts as the only permitted update.
revoke update on public.arlyx_direct_messages from authenticated;
grant update (read_at) on public.arlyx_direct_messages to authenticated;
