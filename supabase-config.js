/**
 * NEXORA HOME — Supabase Configuration
 * 
 * Вставьте здесь ваш SUPABASE_URL и SUPABASE_PUBLISHABLE_KEY (anon key).
 * Внимание: НИКОГДА не вставляйте сюда service_role key!
 * 
 * Ключи также можно настроить прямо в интерфейсе приложения (кнопка Облако -> Настройки подключения)
 * или через localStorage ('nexora_supabase_url', 'nexora_supabase_key').
 */
(function(global) {
  'use strict';

  global.NEXORA_SUPABASE_CONFIG = {
    // Вставьте URL вашего проекта Supabase (например: 'https://xxxxxxxxxxxxxxxx.supabase.co')
    url: global.NEXORA_SUPABASE_CONFIG?.url || localStorage.getItem('nexora_supabase_url') || '',

    // Вставьте публичный anon / publishable key
    anonKey: global.NEXORA_SUPABASE_CONFIG?.anonKey || localStorage.getItem('nexora_supabase_key') || ''
  };
})(window);
