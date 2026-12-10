-- Ownership validation only reads trusted database state.
alter function public.require_owner(uuid) stable;
