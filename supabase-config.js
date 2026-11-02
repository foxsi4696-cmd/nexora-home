/**
 * NEXORA HOME — Supabase Configuration
 *
 * Публичный (publishable / anon) ключ Supabase.
 * Этот ключ намеренно встроен в браузерный код — он предназначен
 * для клиентской стороны. Защита данных обеспечивается RLS-политиками
 * на стороне Supabase, а не секретностью этого ключа.
 *
 * НИКОГДА не вставляйте сюда service_role key!
 */
(function(global) {
  'use strict';

  global.NEXORA_SUPABASE_CONFIG = {
    url: 'https://ibccixfrbrjqvpoggcyi.supabase.co',
    anonKey: 'sb_publishable_7c_QqzkFvE4mWA6aUVrt1Q_UOaWPS0b'
  };
})(window);
