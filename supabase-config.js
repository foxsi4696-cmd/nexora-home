/**
 * NEXORA HOME — Supabase Configuration
 * 
 * Вставьте здесь ваш SUPABASE_URL и SUPABASE_PUBLISHABLE_KEY (anon key).
 * Внимание: НИКОГДА не вставляйте сюда service_role key!
 * 
 * Ключи также можно настроить прямо в интерфейсе приложения (кнопка «Облако» -> «Подключение»)
 * или через localStorage ('nexora_supabase_url', 'nexora_supabase_key').
 */
(function(global) {
  'use strict';

  global.NEXORA_SUPABASE_CONFIG = {
    // URL вашего проекта Supabase:
    url: 'https://ibccixfrbrjqvpoggcyi.supabase.co',

    // Вставьте ваш Supabase Publishable Key (anon key, начинается с eyJhbGci...):
    anonKey: global.NEXORA_SUPABASE_CONFIG?.anonKey || localStorage.getItem('nexora_supabase_key') || ''
  };
})(window);
