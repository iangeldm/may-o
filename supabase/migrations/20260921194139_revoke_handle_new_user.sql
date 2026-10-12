-- May-O: el trigger handle_new_user se ejecuta solo; nadie debe poder llamarlo
-- por la API. Ya está al final de users_and_chats; se repite aquí porque en la
-- base se aplicó como migración aparte (y revoke es idempotente).

revoke execute on function public.handle_new_user() from public, anon, authenticated;
