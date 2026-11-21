/**
 * NEXORA HOME — Supabase Cloud Sync & Authentication Module
 * Version: 2.1 (Multi-user Data Isolation, Underlays Sync & Password Recovery via Supabase Auth v2)
 * 
 * Features:
 * - Password Reset Flow: resetPasswordForEmail + updateUser({ password })
 * - Deep Link Recovery Handler: intercepts PASSWORD_RECOVERY event and recovery URLs
 * - Strict User Data Isolation (projects of different users never mix in IndexedDB or UI)
 * - Underlays Cloud Sync linked to project ownership
 * - Seamless integration with IndexedDB (offline-first architecture)
 * - Email + Password authentication via Supabase Auth
 * - Row Level Security (RLS) compliant cloud storage
 * - Automatic background syncing with conflict resolution
 * - Non-intrusive UI widgets matching Quiet Luxury design tokens
 */

(function(global) {
  'use strict';

  // State
  let supabaseClient = null;
  let currentUser = null;
  let syncStatus = 'idle'; // 'idle' | 'syncing' | 'synced' | 'error' | 'offline'
  let syncMessage = 'Готов к синхронизации';

  // Config getters
  function getConfig() {
    const cfg = global.NEXORA_SUPABASE_CONFIG || {};
    const url = cfg.url || localStorage.getItem('nexora_supabase_url') || '';
    const anonKey = cfg.anonKey || localStorage.getItem('nexora_supabase_key') || '';
    return { url: url.trim(), anonKey: anonKey.trim() };
  }

  function hasValidConfig() {
    const { url, anonKey } = getConfig();
    return url.length > 0 && anonKey.length > 0;
  }

  // Initialize client (Single Shared Instance)
  function initClient() {
    const { url, anonKey } = getConfig();
    if (!url || !anonKey) {
      console.log('[Supabase] Missing URL or Anon Key. Running in offline/local mode.');
      return null;
    }
    if (global.supabase && typeof global.supabase.createClient === 'function') {
      try {
        if (!supabaseClient) {
          supabaseClient = global.supabase.createClient(url, anonKey, {
            auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
            }
          });

          // Listen to auth events including PASSWORD_RECOVERY and TOKEN_REFRESHED
          supabaseClient.auth.onAuthStateChange(async (event, session) => {
            console.log('[Supabase Auth Event]', event);
            if (event === 'PASSWORD_RECOVERY') {
              openCloudModal();
              showResetPasswordView();
            } else if (event === 'SIGNED_IN') {
              currentUser = session ? session.user : null;
              updateHeaderWidget();
              if (currentUser) {
                syncUserPrices();
              }
            } else if (event === 'SIGNED_OUT') {
              currentUser = null;
              updateHeaderWidget();
              if (global.NexoraStore && typeof global.NexoraStore.setUserPriceOverrides === 'function') {
                global.NexoraStore.setUserPriceOverrides({});
              }
            }
          });
        }
        return supabaseClient;
      } catch (err) {
        console.error('[Supabase] Init error:', err);
        return null;
      }
    } else {
      console.warn('[Supabase] Supabase JS SDK not loaded yet.');
      return null;
    }
  }

  // Auth Operations
  async function checkSession() {
    if (!supabaseClient) initClient();
    if (!supabaseClient) return null;
    try {
      const { data: { session }, error } = await supabaseClient.auth.getSession();
      if (error) throw error;
      currentUser = session ? session.user : null;
      updateHeaderWidget();
      if (currentUser) {
        setSyncState('synced', `Подключено: ${currentUser.email}`);
        await syncAllProjects();
        await syncUserPrices();
      }
      return currentUser;
    } catch (e) {
      console.warn('[Supabase] Session check error:', e);
      currentUser = null;
      updateHeaderWidget();
      return null;
    }
  }

  async function signIn(email, password) {
    if (!supabaseClient) initClient();
    if (!supabaseClient) throw new Error('Supabase не настроен. Проверьте URL и ключ проекта.');
    
    setSyncState('syncing', 'Вход в аккаунт...');
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) {
      setSyncState('error', error.message);
      throw error;
    }
    currentUser = data.user;
    updateHeaderWidget();
    setSyncState('synced', `Вход выполнен: ${currentUser.email}`);
    showToast(`Добро пожаловать, ${currentUser.email}!`);
    
    // Sync cloud projects & refresh UI gallery
    await syncAllProjects();
    if (typeof global.renderProjectsGallery === 'function') {
      global.renderProjectsGallery();
    }
    return data;
  }

  async function signUp(email, password) {
    if (!supabaseClient) initClient();
    if (!supabaseClient) throw new Error('Supabase не настроен. Проверьте URL и ключ проекта.');
    
    setSyncState('syncing', 'Регистрация аккаунта...');
    const { data, error } = await supabaseClient.auth.signUp({ email, password });
    if (error) {
      setSyncState('error', error.message);
      throw error;
    }
    currentUser = data.user;
    updateHeaderWidget();
    setSyncState('synced', 'Регистрация успешна');
    showToast('Регистрация прошла успешно! Проверьте почту для подтверждения, если требуется.');
    return data;
  }

  async function signOut() {
    if (!supabaseClient) return;
    try {
      await supabaseClient.auth.signOut();
    } catch (e) {
      console.warn('[Supabase] Sign out error:', e);
    }

    // 1. Clear active user
    currentUser = null;
    updateHeaderWidget();
    setSyncState('idle', 'Выход выполнен (гостевой режим)');
    showToast('Вы вышли из облачного аккаунта');

    // 2. Prevent data bleeding: reset active project in editor to local default villa
    try {
      const currentProj = global.store ? global.store.getState() : null;
      if (currentProj && currentProj.id !== 'proj_villa_108') {
        if (typeof global.openProject === 'function') {
          global.openProject('proj_villa_108');
        }
      }
    } catch (err) {
      console.warn('Reset to default project on sign out:', err);
    }

    // 3. Refresh projects gallery to show only local guest projects
    if (typeof global.renderProjectsGallery === 'function') {
      global.renderProjectsGallery();
    }
  }

  // --- PASSWORD RECOVERY VIA SUPABASE AUTH V2 ---

  /**
   * Request password reset email
   */
  async function resetPasswordForEmail(email) {
    if (!supabaseClient) initClient();
    if (!supabaseClient) throw new Error('Supabase не настроен. Проверьте URL и ключ проекта.');

    // Build absolute redirect URL for local or production deployment
    const redirectUrl = window.location.origin + window.location.pathname;

    const { data, error } = await supabaseClient.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl
    });

    if (error) throw error;
    return data;
  }

  /**
   * Update password for recovered user session
   */
  async function updateUserPassword(newPassword) {
    if (!supabaseClient) initClient();
    if (!supabaseClient) throw new Error('Supabase не настроен.');

    const { data, error } = await supabaseClient.auth.updateUser({
      password: newPassword
    });

    if (error) throw error;
    return data;
  }

  // Sync State Helper
  function setSyncState(status, message) {
    syncStatus = status;
    syncMessage = message || '';
    updateSyncIndicator();
  }

  // Cloud Project Operations
  async function syncProjectToCloud(proj) {
    if (!supabaseClient || !currentUser) return false;
    if (!proj || !proj.id) return false;

    // Do not upload guest/template projects unless modified by user
    if (proj.id === 'proj_villa_108' && !proj.userId) {
      return false;
    }

    try {
      setSyncState('syncing', `Синхронизация «${proj.projectMeta?.name || proj.id}»...`);

      const payload = {
        id: proj.id,
        user_id: currentUser.id,
        name: proj.projectMeta?.name || 'Без названия',
        data: proj,
        updated_at: proj.updatedAt || new Date().toISOString()
      };

      const { error } = await supabaseClient
        .from('projects')
        .upsert(payload, { onConflict: 'id' });

      if (error) throw error;

      setSyncState('synced', 'Синхронизировано с облаком');
      return true;
    } catch (err) {
      console.error('[Supabase] syncProjectToCloud error:', err);
      setSyncState('error', 'Ошибка сохранения в облако');
      return false;
    }
  }

  async function deleteProjectFromCloud(id) {
    if (!supabaseClient || !currentUser) return false;
    try {
      const { error } = await supabaseClient
        .from('projects')
        .delete()
        .eq('id', id);
      if (error) throw error;
      return true;
    } catch (err) {
      console.error('[Supabase] deleteProjectFromCloud error:', err);
      return false;
    }
  }

  // Underlays Cloud Sync
  async function syncUnderlayToCloud(projectId, data) {
    if (!supabaseClient || !currentUser || !projectId) return false;
    try {
      const { error } = await supabaseClient
        .from('project_underlays')
        .upsert({
          project_id: projectId,
          data: data,
          updated_at: new Date().toISOString()
        }, { onConflict: 'project_id' });
      if (error) throw error;
      return true;
    } catch (e) {
      console.warn('[Supabase] syncUnderlayToCloud error:', e);
      return false;
    }
  }

  async function fetchUnderlayFromCloud(projectId) {
    if (!supabaseClient || !currentUser || !projectId) return null;
    try {
      const { data, error } = await supabaseClient
        .from('project_underlays')
        .select('data')
        .eq('project_id', projectId)
        .maybeSingle();
      if (error) throw error;
      return data ? data.data : null;
    } catch (e) {
      console.warn('[Supabase] fetchUnderlayFromCloud error:', e);
      return null;
    }
  }

  async function deleteUnderlayFromCloud(projectId) {
    if (!supabaseClient || !currentUser || !projectId) return false;
    try {
      const { error } = await supabaseClient
        .from('project_underlays')
        .delete()
        .eq('project_id', projectId);
      if (error) throw error;
      return true;
    } catch (e) {
      console.warn('[Supabase] deleteUnderlayFromCloud error:', e);
      return false;
    }
  }

  async function syncAllProjects() {
    if (!supabaseClient || !currentUser) return;
    if (!global.NexoraProjectsDB) return;

    try {
      setSyncState('syncing', 'Синхронизация проектов...');

      // 1. Fetch user projects from cloud (RLS ensures only current user's projects are returned)
      const { data: cloudProjects, error } = await supabaseClient
        .from('projects')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) throw error;

      // 2. Fetch local projects from IndexedDB
      const allLocalProjects = await global.NexoraProjectsDB._origListProjects();
      const localUserProjects = allLocalProjects.filter(p => p.userId === currentUser.id);
      const localMap = new Map(localUserProjects.map(p => [p.id, p]));

      // 3. Reconcile Cloud -> Local
      if (Array.isArray(cloudProjects)) {
        for (const cp of cloudProjects) {
          const cloudData = cp.data;
          // Stamp user ownership
          cloudData.userId = currentUser.id;
          const localData = localMap.get(cp.id);

          if (!localData) {
            // New from cloud -> save to local IndexedDB
            await global.NexoraProjectsDB._origSaveProject(cloudData);
          } else {
            // Compare timestamps
            const cloudTime = new Date(cp.updated_at || cloudData.updatedAt || 0).getTime();
            const localTime = new Date(localData.updatedAt || 0).getTime();

            if (cloudTime > localTime) {
              await global.NexoraProjectsDB._origSaveProject(cloudData);
            } else if (localTime > cloudTime) {
              // Local is newer -> update cloud
              await syncProjectToCloud(localData);
            }
          }
        }
      }

      // 4. Reconcile Local -> Cloud (local projects created by this user not yet in cloud)
      const cloudIds = new Set((cloudProjects || []).map(p => p.id));
      for (const lp of localUserProjects) {
        if (!cloudIds.has(lp.id) && lp.id !== 'proj_villa_108') {
          await syncProjectToCloud(lp);
        }
      }

      setSyncState('synced', 'Все проекты синхронизированы');
      
      // Refresh UI gallery if open
      if (typeof global.renderProjectsGallery === 'function') {
        global.renderProjectsGallery();
      }
    } catch (err) {
      console.error('[Supabase] syncAllProjects error:', err);
      setSyncState('error', 'Ошибка синхронизации: ' + (err.message || err));
    }
  }

  // --- MONKEY PATCH NexoraProjectsDB ---
  function patchProjectsDB() {
    const db = global.NexoraProjectsDB;
    if (!db || db.__supabasePatched) return;

    db._origSaveProject = db.saveProject;
    db._origListProjects = db.listProjects;
    db._origGetProject = db.getProject;
    db._origDeleteProject = db.deleteProject;
    db._origSaveUnderlay = db.saveUnderlay;
    db._origGetUnderlay = db.getUnderlay;
    db._origDeleteUnderlay = db.deleteUnderlay;

    // Overridden saveProject: tags project with current user ID to ensure strict isolation
    db.saveProject = async function(proj) {
      if (!proj) return false;
      
      // Stamp user ownership
      if (currentUser) {
        proj.userId = currentUser.id;
      } else if (!proj.userId) {
        proj.userId = 'local_guest';
      }

      // 1. Local IndexedDB first (guaranteed offline durability)
      const res = await db._origSaveProject(proj);

      // 2. Async cloud sync
      if (currentUser && supabaseClient) {
        syncProjectToCloud(proj).catch(e => console.warn('Cloud sync error in saveProject:', e));
      }
      return res;
    };

    // Overridden listProjects: strictly isolates projects per user
    db.listProjects = async function() {
      const all = await db._origListProjects();
      if (!Array.isArray(all)) return [];

      if (currentUser) {
        // Authenticated: show current user's projects + default template villa
        return all.filter(p => p.id === 'proj_villa_108' || p.userId === currentUser.id);
      } else {
        // Guest mode: show only guest/local projects, never leak authenticated users' projects
        return all.filter(p => p.id === 'proj_villa_108' || !p.userId || p.userId === 'local_guest');
      }
    };

    // Overridden deleteProject
    db.deleteProject = async function(id) {
      const res = await db._origDeleteProject(id);
      if (currentUser && supabaseClient) {
        deleteProjectFromCloud(id).catch(e => console.warn('Cloud delete error:', e));
      }
      return res;
    };

    // Overridden underlay operations
    db.saveUnderlay = async function(projectId, data) {
      const res = await db._origSaveUnderlay(projectId, data);
      if (currentUser && supabaseClient) {
        syncUnderlayToCloud(projectId, data).catch(e => console.warn('Cloud underlay sync error:', e));
      }
      return res;
    };

    db.getUnderlay = async function(projectId) {
      let local = await db._origGetUnderlay(projectId);
      if (!local && currentUser && supabaseClient) {
        const cloudData = await fetchUnderlayFromCloud(projectId);
        if (cloudData) {
          await db._origSaveUnderlay(projectId, cloudData);
          local = await db._origGetUnderlay(projectId);
        }
      }
      return local;
    };

    db.deleteUnderlay = async function(projectId) {
      const res = await db._origDeleteUnderlay(projectId);
      if (currentUser && supabaseClient) {
        deleteUnderlayFromCloud(projectId).catch(e => console.warn('Cloud underlay delete error:', e));
      }
      return res;
    };

    db.__supabasePatched = true;
    console.log('[Supabase] NexoraProjectsDB successfully patched with isolated cloud sync layer.');
  }

  // --- OVERRIDE saveProjectSnapshot ---
  function patchSaveProjectSnapshot() {
    const origSnapshot = global.saveProjectSnapshot;
    global.saveProjectSnapshot = async function() {
      const isReadOnly = (global.NexoraViewerMode && typeof global.NexoraViewerMode.isViewerMode === 'function' && global.NexoraViewerMode.isViewerMode()) ||
                         (global.store && global.store.getState() && global.store.getState().readOnly);
      if (isReadOnly) {
        if (typeof showToast === 'function') {
          showToast('Проект открыт в режиме просмотра (только чтение)');
        }
        return;
      }
      if (typeof origSnapshot === 'function') {
        origSnapshot(); // updates store.saveState() (localStorage)
      } else if (global.store) {
        global.store.saveState();
      }

      // Also persist to IndexedDB & Supabase
      if (global.NexoraProjectsDB && global.store) {
        const state = global.store.getState();
        await global.NexoraProjectsDB.saveProject(state);
      }

      if (currentUser) {
        showToast('Проект сохранен локально и в облаке Supabase');
      } else {
        showToast('Проект сохранен в локальное хранилище');
      }
    };
  }

  // --- UI VIEWS SWITCHING ---
  function showLoginView(e) {
    if (e) e.preventDefault();
    const signedOut = document.getElementById('supa-signed-out-box');
    const viewForgot = document.getElementById('supa-view-forgot');
    const viewReset = document.getElementById('supa-view-reset');
    const errBox = document.getElementById('supa-auth-error');

    if (signedOut) signedOut.style.display = 'block';
    if (viewForgot) viewForgot.style.display = 'none';
    if (viewReset) viewReset.style.display = 'none';
    if (errBox) errBox.style.display = 'none';
  }

  function showForgotView(e) {
    if (e) e.preventDefault();
    const signedOut = document.getElementById('supa-signed-out-box');
    const viewForgot = document.getElementById('supa-view-forgot');
    const viewReset = document.getElementById('supa-view-reset');
    const inputEmail = document.getElementById('supa-input-email');
    const forgotEmail = document.getElementById('supa-forgot-email');
    const errBox = document.getElementById('supa-forgot-error');
    const successBox = document.getElementById('supa-forgot-success');

    // Pre-fill email if user already typed it in login form
    if (forgotEmail && inputEmail && inputEmail.value) {
      forgotEmail.value = inputEmail.value;
    }
    if (errBox) errBox.style.display = 'none';
    if (successBox) successBox.style.display = 'none';

    if (signedOut) signedOut.style.display = 'none';
    if (viewForgot) viewForgot.style.display = 'block';
    if (viewReset) viewReset.style.display = 'none';
  }

  function showResetPasswordView() {
    const signedOut = document.getElementById('supa-signed-out-box');
    const signedIn = document.getElementById('supa-signed-in-box');
    const viewForgot = document.getElementById('supa-view-forgot');
    const viewReset = document.getElementById('supa-view-reset');
    const errBox = document.getElementById('supa-reset-error');

    switchTab('auth');
    if (signedOut) signedOut.style.display = 'none';
    if (signedIn) signedIn.style.display = 'none';
    if (viewForgot) viewForgot.style.display = 'none';
    if (viewReset) viewReset.style.display = 'block';
    if (errBox) errBox.style.display = 'none';
  }

  // --- UI COMPONENTS & MODAL ---
  function createUI() {
    // 1. Inject Cloud Button in header-actions
    const headerActions = document.querySelector('.header-actions');
    if (false && headerActions && !document.getElementById('btn-cloud-sync')) {
      const btn = document.createElement('button');
      btn.className = 'btn-header';
      btn.id = 'btn-cloud-sync';
      btn.onclick = openCloudModal;
      btn.title = 'Облако и синхронизация проектов (Supabase)';
      btn.innerHTML = `
        <svg id="cloud-status-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>
        </svg>
        <span id="cloud-btn-label">Облако</span>
        <span id="cloud-status-dot" class="cloud-dot-idle"></span>
      `;
      // Insert before "Сохранить проект" (or at beginning)
      const saveBtn = headerActions.querySelector('.btn-header.primary');
      if (saveBtn) {
        headerActions.insertBefore(btn, saveBtn);
      } else {
        headerActions.appendChild(btn);
      }
    }

    // 2. Inject Modal Dialog
    if (!document.getElementById('supabase-modal-backdrop')) {
      const modal = document.createElement('div');
      modal.id = 'supabase-modal-backdrop';
      modal.className = 'supa-modal-backdrop';
      modal.style.display = 'none';
      modal.innerHTML = `
        <div class="supa-modal-card">
          <div class="supa-modal-header">
            <div style="display:flex; align-items:center; gap:8px;">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--gold, #c8a876)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>
              </svg>
              <h2 style="font-size:16px; font-weight:500; letter-spacing:0.04em; color:var(--text-main, #f0f0f2);">NEXORA CLOUD • SUPABASE</h2>
            </div>
            <button class="supa-modal-close" onclick="window.NexoraSupabase.closeModal()">&times;</button>
          </div>

          <div class="supa-tabs">
            <button id="supa-tab-auth" class="supa-tab-btn active" onclick="window.NexoraSupabase.switchTab('auth')">Вход / Регистрация</button>
            <button id="supa-tab-config" class="supa-tab-btn" style="display:none;" onclick="window.NexoraSupabase.switchTab('config')">Подключение</button>
          </div>

          <!-- TAB 1: AUTH -->
          <div id="supa-view-auth" class="supa-tab-content">
            <!-- If signed in -->
            <div id="supa-signed-in-box" style="display:none;">
              <div class="supa-user-profile">
                <div class="supa-user-avatar" id="supa-avatar-text">U</div>
                <div>
                  <div style="font-size:13px; font-weight:500; color:var(--text-main);" id="supa-profile-email">user@example.com</div>
                  <div style="font-size:11px; color:var(--text-muted);" id="supa-profile-status">Синхронизировано</div>
                </div>
              </div>
              <div style="margin:16px 0; display:flex; gap:8px;">
                <button class="btn-header primary" style="flex:1;" onclick="window.NexoraSupabase.syncNow()">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:4px; vertical-align:middle;"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg> Синхронизировать сейчас
                </button>
                <button class="btn-header" style="flex:1;" onclick="window.NexoraSupabase.signOutUser()">
                  Выйти
                </button>
              </div>
              <div style="margin-top:14px; padding-top:12px; border-top:1px solid var(--border-subtle, rgba(255,255,255,0.08));">
                <button id="btn-delete-user-data" class="btn-header" style="width:100%; justify-content:center; color:#f87171; border-color:rgba(248,113,113,0.3); font-size:11.5px; padding:8px 12px; cursor:pointer;" onclick="window.NexoraSupabase.handleDeleteUserData()">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:4px; vertical-align:middle;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Удалить мои данные
                </button>
                <div id="supa-delete-msg" style="display:none; margin-top:10px; font-size:11.5px; line-height:1.45; border-radius:6px; padding:10px;"></div>
              </div>
            </div>

            <!-- View 1: Default Sign In / Sign Up Form -->
            <div id="supa-signed-out-box">
              <div style="font-size:12px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
                Войдите с Email и паролем, чтобы сохранять ваши 3D-проекты в облако Supabase и иметь к ним доступ с любого устройства.
              </div>
              
              <div class="supa-input-group">
                <label>Email</label>
                <input type="email" id="supa-input-email" placeholder="name@domain.com" autocomplete="email">
              </div>

              <div class="supa-input-group">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <label style="margin-bottom:0;">Пароль</label>
                  <a href="#" class="supa-link" onclick="window.NexoraSupabase.showForgotView(event)">Забыли пароль?</a>
                </div>
                <input type="password" id="supa-input-password" placeholder="••••••••" autocomplete="current-password">
              </div>

              <div class="supa-input-group" id="supa-privacy-group" style="display:flex; align-items:center; gap:8px; margin-top:10px; margin-bottom:12px;">
                <input type="checkbox" id="supa-consent-checkbox" style="width:16px; height:16px; margin:0; accent-color:var(--gold, #c8a876); cursor:pointer;">
                <label for="supa-consent-checkbox" style="font-size:11.5px; color:var(--text-muted); cursor:pointer; text-transform:none; letter-spacing:normal; margin-bottom:0;">
                  Я согласен с <a href="privacy.html" target="_blank" class="supa-link">политикой конфиденциальности</a>
                </label>
              </div>

              <div id="supa-auth-error" class="supa-error-msg" style="display:none;"></div>

              <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn-header primary" style="flex:1; justify-content:center; padding:9px 16px;" onclick="window.NexoraSupabase.handleSignIn()">
                  Войти
                </button>
                <button class="btn-header" style="flex:1; justify-content:center; padding:9px 16px;" onclick="window.NexoraSupabase.handleSignUp()">
                  Создать аккаунт
                </button>
              </div>
            </div>

            <!-- View 2: Forgot Password Request Form -->
            <div id="supa-view-forgot" style="display:none;">
              <div style="font-size:12px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
                Укажите адрес электронной почты вашего аккаунта для сброса пароля.
              </div>

              <div class="supa-input-group">
                <label>Email</label>
                <input type="email" id="supa-forgot-email" placeholder="name@domain.com" autocomplete="email">
              </div>

              <div id="supa-forgot-error" class="supa-error-msg" style="display:none;"></div>
              <div id="supa-forgot-success" class="supa-success-msg" style="display:none;"></div>

              <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn-header primary" style="flex:2; justify-content:center; padding:9px 16px;" onclick="window.NexoraSupabase.handleSendReset()">
                  Сбросить пароль
                </button>
                <button class="btn-header" style="flex:1; justify-content:center; padding:9px 16px;" onclick="window.NexoraSupabase.showLoginView(event)">
                  Назад
                </button>
              </div>
            </div>

            <!-- View 3: Set New Password Form (Arrived from email link) -->
            <div id="supa-view-reset" style="display:none;">
              <div style="font-size:12px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
                Придумайте новый надёжный пароль для вашего аккаунта (не менее 6 символов).
              </div>

              <div class="supa-input-group">
                <label>Новый пароль</label>
                <input type="password" id="supa-reset-new-password" placeholder="••••••••" autocomplete="new-password">
              </div>

              <div id="supa-reset-error" class="supa-error-msg" style="display:none;"></div>

              <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn-header primary" style="flex:1; justify-content:center; padding:9px 16px;" onclick="window.NexoraSupabase.handleSaveNewPassword()">
                  Сохранить новый пароль
                </button>
              </div>
            </div>
          </div>

          <!-- TAB 2: CONFIG -->
          <div id="supa-view-config" class="supa-tab-content" style="display:none;">
            <div style="font-size:12px; color:var(--text-muted); margin-bottom:14px; line-height:1.5;">
              Параметры вашего Supabase-проекта (URL и публичный anon key). Настройки сохраняются локально в браузере.
            </div>

            <div class="supa-input-group">
              <label>SUPABASE_URL</label>
              <input type="text" id="supa-cfg-url" placeholder="https://xxxxxxxxxxxx.supabase.co">
            </div>

            <div class="supa-input-group">
              <label>SUPABASE_PUBLISHABLE_KEY (anon key)</label>
              <input type="password" id="supa-cfg-key" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...">
            </div>

            <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:16px;">
              <button class="btn-header primary" onclick="window.NexoraSupabase.saveConfig()">
                Сохранить настройки
              </button>
            </div>
          </div>

          <div class="supa-modal-footer">
            <span id="supa-footer-status">Готов</span>
            <span style="color:var(--text-muted);"><a href="privacy.html" target="_blank" class="supa-link" style="font-size:11px;">Политика конфиденциальности</a> • <a href="licenses.html" target="_blank" class="supa-link" style="font-size:11px;">Лицензии</a> • RLS Enabled</span>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      // Dev mode: show "Подключение" tab only when URL contains ?dev=1
      if (new URLSearchParams(window.location.search).get('dev') === '1') {
        const devTab = document.getElementById('supa-tab-config');
        if (devTab) devTab.style.display = '';
      }
    }

    injectStyles();
    updateHeaderWidget();
  }

  function injectStyles() {
    if (document.getElementById('nexora-supabase-styles')) return;
    const style = document.createElement('style');
    style.id = 'nexora-supabase-styles';
    style.textContent = `
      .cloud-dot-idle { display:inline-block; width:6px; height:6px; border-radius:50%; background:#888; margin-left:4px; }
      .cloud-dot-synced { display:inline-block; width:6px; height:6px; border-radius:50%; background:#4ade80; box-shadow:0 0 6px rgba(74,222,128,0.5); margin-left:4px; }
      .cloud-dot-syncing { display:inline-block; width:6px; height:6px; border-radius:50%; background:#38bdf8; animation:supaPulse 1s infinite alternate; margin-left:4px; }
      .cloud-dot-error { display:inline-block; width:6px; height:6px; border-radius:50%; background:#f87171; margin-left:4px; }
      
      @keyframes supaPulse {
        from { opacity: 0.3; transform: scale(0.9); }
        to { opacity: 1; transform: scale(1.2); }
      }

      .supa-link {
        color: var(--gold, #c8a876);
        text-decoration: none;
        font-size: 11px;
        cursor: pointer;
        transition: opacity 0.2s;
      }
      .supa-link:hover {
        text-decoration: underline;
        opacity: 0.9;
      }

      .supa-modal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0,0,0,0.7);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        z-index: 99999;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .supa-modal-card {
        background: var(--bg-card, #1c1c1f);
        border: 1px solid var(--border-subtle, rgba(255,255,255,0.1));
        box-shadow: 0 24px 48px rgba(0,0,0,0.6);
        border-radius: 10px;
        width: 440px;
        max-width: 90vw;
        overflow: hidden;
        font-family: inherit;
        color: var(--text-main, #f0f0f2);
      }
      .supa-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 16px 20px;
        border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08));
      }
      .supa-modal-close {
        background: none;
        border: none;
        color: var(--text-muted, #8e8e93);
        font-size: 20px;
        cursor: pointer;
        padding: 4px;
        line-height: 1;
      }
      .supa-modal-close:hover { color: #fff; }
      .supa-tabs {
        display: flex;
        background: rgba(0,0,0,0.25);
        border-bottom: 1px solid var(--border-subtle, rgba(255,255,255,0.08));
      }
      .supa-tab-btn {
        flex: 1;
        padding: 10px 16px;
        background: none;
        border: none;
        color: var(--text-muted, #8e8e93);
        font-size: 12px;
        cursor: pointer;
        border-bottom: 2px solid transparent;
        transition: all 0.2s ease;
      }
      .supa-tab-btn.active {
        color: var(--gold, #c8a876);
        border-bottom-color: var(--gold, #c8a876);
      }
      .supa-tab-content {
        padding: 20px;
      }
      .supa-input-group {
        margin-bottom: 14px;
      }
      .supa-input-group label {
        display: block;
        font-size: 11px;
        color: var(--text-muted, #8e8e93);
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 6px;
      }
      .supa-input-group input {
        width: 100%;
        box-sizing: border-box;
        padding: 9px 12px;
        background: rgba(255,255,255,0.05);
        border: 1px solid var(--border-subtle, rgba(255,255,255,0.12));
        border-radius: 6px;
        color: #fff;
        font-size: 13px;
        outline: none;
        transition: border 0.2s;
      }
      .supa-input-group input:focus {
        border-color: var(--gold, #c8a876);
      }
      .supa-error-msg {
        color: #f87171;
        background: rgba(248,113,113,0.1);
        border: 1px solid rgba(248,113,113,0.2);
        border-radius: 6px;
        padding: 8px 12px;
        font-size: 12px;
        margin-top: 10px;
      }
      .supa-success-msg {
        color: #4ade80;
        background: rgba(74,222,128,0.1);
        border: 1px solid rgba(74,222,128,0.25);
        border-radius: 6px;
        padding: 10px 12px;
        font-size: 12px;
        line-height: 1.45;
        margin-top: 10px;
      }
      .supa-user-profile {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        background: rgba(255,255,255,0.04);
        border-radius: 8px;
        border: 1px solid var(--border-subtle, rgba(255,255,255,0.08));
      }
      .supa-user-avatar {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: var(--gold, #c8a876);
        color: #000;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 15px;
      }
      .supa-modal-footer {
        padding: 10px 20px;
        background: rgba(0,0,0,0.3);
        border-top: 1px solid var(--border-subtle, rgba(255,255,255,0.08));
        font-size: 11px;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
    `;
    document.head.appendChild(style);
  }

  function updateHeaderWidget() {
    const btnLabel = document.getElementById('cloud-btn-label');
    const dot = document.getElementById('cloud-status-dot');
    // FIX BUG3: support the static index.html cloud button label
    const headerCloudLabel = document.getElementById('header-cloud-label');
    if (headerCloudLabel) {
      headerCloudLabel.innerText = currentUser ? currentUser.email.split('@')[0] : 'Облако';
    }
    const profileEmail = document.getElementById('supa-profile-email');
    const avatar = document.getElementById('supa-avatar-text');
    const signedInBox = document.getElementById('supa-signed-in-box');
    const signedOutBox = document.getElementById('supa-signed-out-box');

    if (currentUser) {
      if (btnLabel) btnLabel.innerText = currentUser.email.split('@')[0];
      if (dot) {
        dot.className = syncStatus === 'syncing' ? 'cloud-dot-syncing' : (syncStatus === 'error' ? 'cloud-dot-error' : 'cloud-dot-synced');
      }
      if (profileEmail) profileEmail.innerText = currentUser.email;
      if (avatar) avatar.innerText = (currentUser.email[0] || 'U').toUpperCase();
      if (signedInBox) signedInBox.style.display = 'block';
      if (signedOutBox) signedOutBox.style.display = 'none';
    } else {
      if (btnLabel) btnLabel.innerText = 'Облако';
      if (dot) dot.className = 'cloud-dot-idle';
      if (signedInBox) signedInBox.style.display = 'none';
      if (signedOutBox) signedOutBox.style.display = 'block';
    }
  }

  function updateSyncIndicator() {
    updateHeaderWidget();
    const statusText = document.getElementById('supa-profile-status');
    const footerStatus = document.getElementById('supa-footer-status');
    if (statusText) statusText.innerText = syncMessage;
    if (footerStatus) footerStatus.innerText = syncMessage;
  }

  function openCloudModal() {
    const modal = document.getElementById('supabase-modal-backdrop');
    if (!modal) return;
    
    // Fill current config inputs
    const cfg = getConfig();
    const urlInput = document.getElementById('supa-cfg-url');
    const keyInput = document.getElementById('supa-cfg-key');
    if (urlInput) urlInput.value = cfg.url;
    if (keyInput) keyInput.value = cfg.anonKey;

    modal.style.display = 'flex';
  }

  function closeModal() {
    const modal = document.getElementById('supabase-modal-backdrop');
    if (modal) modal.style.display = 'none';
  }

  function switchTab(tabName) {
    const tabAuth = document.getElementById('supa-tab-auth');
    const tabConfig = document.getElementById('supa-tab-config');
    const viewAuth = document.getElementById('supa-view-auth');
    const viewConfig = document.getElementById('supa-view-config');

    if (tabName === 'auth') {
      if (tabAuth) tabAuth.classList.add('active');
      if (tabConfig) tabConfig.classList.remove('active');
      if (viewAuth) viewAuth.style.display = 'block';
      if (viewConfig) viewConfig.style.display = 'none';
    } else {
      if (tabAuth) tabAuth.classList.remove('active');
      if (tabConfig) tabConfig.classList.add('active');
      if (viewAuth) viewAuth.style.display = 'none';
      if (viewConfig) viewConfig.style.display = 'block';
    }
  }

  async function handleSignIn() {
    const email = document.getElementById('supa-input-email').value.trim();
    const pass = document.getElementById('supa-input-password').value;
    const errBox = document.getElementById('supa-auth-error');
    if (errBox) errBox.style.display = 'none';

    if (!email || !pass) {
      if (errBox) {
        errBox.innerText = 'Введите email и пароль';
        errBox.style.display = 'block';
      }
      return;
    }

    try {
      await signIn(email, pass);
      closeModal();
    } catch (e) {
      if (errBox) {
        errBox.innerText = e.message || 'Ошибка входа';
        errBox.style.display = 'block';
      }
    }
  }

  async function handleSignUp() {
    const email = document.getElementById('supa-input-email').value.trim();
    const pass = document.getElementById('supa-input-password').value;
    const consentChecked = document.getElementById('supa-consent-checkbox') ? document.getElementById('supa-consent-checkbox').checked : false;
    const errBox = document.getElementById('supa-auth-error');
    if (errBox) errBox.style.display = 'none';

    if (!consentChecked) {
      if (errBox) {
        errBox.innerText = 'Необходимо согласиться с политикой конфиденциальности';
        errBox.style.display = 'block';
      }
      return;
    }

    if (!email || !pass) {
      if (errBox) {
        errBox.innerText = 'Введите email и пароль';
        errBox.style.display = 'block';
      }
      return;
    }

    if (pass.length < 6) {
      if (errBox) {
        errBox.innerText = 'Пароль должен содержать не менее 6 символов';
        errBox.style.display = 'block';
      }
      return;
    }

    try {
      await signUp(email, pass);
      closeModal();
    } catch (e) {
      if (errBox) {
        errBox.innerText = e.message || 'Ошибка регистрации';
        errBox.style.display = 'block';
      }
    }
  }

  async function handleSendReset() {
    const emailInput = document.getElementById('supa-forgot-email');
    const errBox = document.getElementById('supa-forgot-error');
    const successBox = document.getElementById('supa-forgot-success');
    if (errBox) errBox.style.display = 'none';
    if (successBox) successBox.style.display = 'none';

    const email = emailInput ? emailInput.value.trim() : '';
    if (!email) {
      if (errBox) {
        errBox.innerText = 'Введите адрес электронной почты';
        errBox.style.display = 'block';
      }
      return;
    }

    try {
      await (global.NexoraSupabase?.resetPasswordForEmail || resetPasswordForEmail)(email);
      if (successBox) {
        successBox.innerText = 'Если аккаунт с таким email существует, мы отправили инструкцию по восстановлению пароля.';
        successBox.style.display = 'block';
      }
    } catch (e) {
      if (errBox) {
        errBox.innerText = e.message || 'Ошибка при отправке запроса';
        errBox.style.display = 'block';
      }
    }
  }

  async function handleSaveNewPassword() {
    const passInput = document.getElementById('supa-reset-new-password');
    const errBox = document.getElementById('supa-reset-error');
    if (errBox) errBox.style.display = 'none';

    const newPassword = passInput ? passInput.value : '';
    if (!newPassword || newPassword.length < 6) {
      if (errBox) {
        errBox.innerText = 'Пароль должен содержать не менее 6 символов';
        errBox.style.display = 'block';
      }
      return;
    }

    try {
      await (global.NexoraSupabase?.updateUserPassword || updateUserPassword)(newPassword);
      showToast('Пароль успешно изменён! Войдите с новым паролем.');
      
      // Clean up recovery hash from URL if present
      if (window.location.hash.includes('type=recovery')) {
        window.history.replaceState(null, null, window.location.pathname + window.location.search);
      }
      
      // Return user to normal login view
      showLoginView();
    } catch (e) {
      if (errBox) {
        errBox.innerText = e.message || 'Ошибка обновления пароля';
        errBox.style.display = 'block';
      }
    }
  }

  function saveConfig() {
    const url = document.getElementById('supa-cfg-url').value.trim();
    const key = document.getElementById('supa-cfg-key').value.trim();
    localStorage.setItem('nexora_supabase_url', url);
    localStorage.setItem('nexora_supabase_key', key);
    
    if (global.NEXORA_SUPABASE_CONFIG) {
      global.NEXORA_SUPABASE_CONFIG.url = url;
      global.NEXORA_SUPABASE_CONFIG.anonKey = key;
    }

    initClient();
    checkSession();
    showToast('Параметры Supabase сохранены');
    switchTab('auth');
  }

  function showToast(msg) {
    if (typeof global.showToast === 'function') {
      global.showToast(msg);
    } else {
      const t = document.getElementById('toast-pill');
      if (t) {
        t.innerText = msg;
        t.classList.add('show');
        setTimeout(() => t.classList.remove('show'), 2500);
      } else {
        console.log('[Toast]', msg);
      }
    }
  }

  function checkUrlRecovery() {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    if (hash.includes('type=recovery') || search.includes('type=recovery')) {
      setTimeout(() => {
        openCloudModal();
        showResetPasswordView();
      }, 350);
    }
  }

  // User Prices Operations
  async function syncUserPrices() {
    if (!supabaseClient || !currentUser) return;
    try {
      const { data, error } = await supabaseClient
        .from('user_prices')
        .select('user_id, item_id, price_kzt, source, status, price_date, updated_at')
        .eq('user_id', currentUser.id);
      if (error) throw error;
      const overrides = {};
      (data || []).forEach(row => {
        overrides[row.item_id] = {
          priceKzt: Number(row.price_kzt),
          source: row.source || 'не указан',
          status: row.status || 'ориентировочно',
          updatedAt: row.price_date || (row.updated_at || '').split('T')[0]
        };
      });
      if (global.NexoraStore && typeof global.NexoraStore.setUserPriceOverrides === 'function') {
        global.NexoraStore.setUserPriceOverrides(overrides);
      }
    } catch (err) {
      console.warn('[Supabase] syncUserPrices error:', err);
    }
  }

  async function saveUserPrice(itemId, data) {
    if (!supabaseClient || !currentUser || !itemId) return;
    try {
      await supabaseClient.from('user_prices').upsert({
        user_id: currentUser.id,
        item_id: itemId,
        price_kzt: data.priceKzt,
        source: data.source || 'не указан',
        status: data.status || 'ориентировочно',
        price_date: data.updatedAt || new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id,item_id' });
    } catch (err) {
      console.warn('[Supabase] saveUserPrice error:', err);
    }
  }

  async function deleteUserPrice(itemId) {
    if (!supabaseClient || !currentUser || !itemId) return;
    try {
      await supabaseClient.from('user_prices')
        .delete()
        .eq('user_id', currentUser.id)
        .eq('item_id', itemId);
    } catch (err) {
      console.warn('[Supabase] deleteUserPrice error:', err);
    }
  }

  function getCurrentUser() {
    return currentUser;
  }

  // Auto Bootstrap
  function bootstrap() {
    createUI();
    patchProjectsDB();
    patchSaveProjectSnapshot();
    initClient();
    checkSession();
    checkUrlRecovery();

    // Listen to network status
    window.addEventListener('online', () => {
      setSyncState('synced', 'Сеть восстановлена');
      if (currentUser) syncAllProjects();
    });
    window.addEventListener('offline', () => {
      setSyncState('offline', 'Офлайн режим (IndexedDB)');
    });
  }

  // Run bootstrap on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    setTimeout(bootstrap, 100);
  }


  async function handleDeleteUserData() {
    if (!supabaseClient || !currentUser) {
      showToast('Вы не авторизованы');
      return;
    }

    const confirmed = window.confirm('Вы уверены, что хотите удалить все свои данные (проекты, подложки и сохранённые цены)? Это действие необратимо.');
    if (!confirmed) return;

    const deleteBtn = document.getElementById('btn-delete-user-data');
    const msgBox = document.getElementById('supa-delete-msg');
    if (deleteBtn) {
      deleteBtn.disabled = true;
      deleteBtn.innerText = 'Удаление данных...';
    }
    if (msgBox) {
      msgBox.style.display = 'none';
    }

    setSyncState('syncing', 'Удаление данных пользователя...');

    try {
      const userId = currentUser.id;

      // 1. Delete user project_underlays (fetch project IDs first)
      try {
        const { data: userProjs } = await supabaseClient
          .from('projects')
          .select('id')
          .eq('user_id', userId);
        
        const pIds = (userProjs || []).map(p => p.id);
        if (pIds.length > 0) {
          await supabaseClient
            .from('project_underlays')
            .delete()
            .in('project_id', pIds);
        }
      } catch (eUnderlay) {
        console.warn('[Supabase] Underlays delete error:', eUnderlay);
      }

      // 2. Delete user projects
      const { error: errProj } = await supabaseClient
        .from('projects')
        .delete()
        .eq('user_id', userId);
      if (errProj) console.warn('[Supabase] Projects delete error:', errProj);

      // 3. Delete user prices
      const { error: errPrices } = await supabaseClient
        .from('user_prices')
        .delete()
        .eq('user_id', userId);
      if (errPrices) console.warn('[Supabase] User prices delete error:', errPrices);

      // 4. Clear local cache
      try {
        localStorage.removeItem('nexora_user_prices_' + userId);
        localStorage.removeItem('nexora_projects_' + userId);
        localStorage.removeItem('nexora_active_project_id');
        if (global.NexoraStore && typeof global.NexoraStore.setUserPriceOverrides === 'function') {
          global.NexoraStore.setUserPriceOverrides({});
        }
      } catch (eStorage) {}

      // 5. Attempt auth deletion if custom RPC exists (without elevated admin keys on client)
      let authDeleted = false;
      try {
        const { error: rpcErr } = await supabaseClient.rpc('delete_user_account');
        if (!rpcErr) authDeleted = true;
      } catch (eRpc) {
        authDeleted = false;
      }

      setSyncState('synced', 'Данные успешно удалены');
      
      if (typeof global.renderProjectsGallery === 'function') {
        global.renderProjectsGallery();
      }

      const contactEmail = 'zasur9099@gmail.com';
      const resultMessage = authDeleted
        ? 'Все ваши данные и аккаунт успешно удалены.'
        : 'Данные удалены. Для удаления аккаунта напишите на ' + contactEmail;

      if (msgBox) {
        msgBox.className = 'supa-success-msg';
        msgBox.style.display = 'block';
        msgBox.innerHTML = '<strong>✓</strong> ' + resultMessage;
      }
      showToast(resultMessage);

      // Reset view to default villa if active project was deleted
      try {
        if (typeof global.openProject === 'function') {
          global.openProject('proj_villa_108');
        }
      } catch (eReset) {}

    } catch (err) {
      console.error('[Supabase] Error deleting user data:', err);
      if (msgBox) {
        msgBox.className = 'supa-error-msg';
        msgBox.style.display = 'block';
        msgBox.innerText = 'Ошибка при удалении данных: ' + (err.message || 'попробуйте позже');
      }
      showToast('Ошибка при удалении данных: ' + err.message);
    } finally {
      if (deleteBtn) {
        deleteBtn.disabled = false;
        deleteBtn.innerText = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-right:4px; vertical-align:middle;"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg> Удалить мои данные';
      }
    }
  }

  // Public API
  global.NexoraSupabase = {
    initClient,
    signIn,
    signUp,
    signOutUser: signOut,
    resetPasswordForEmail,
    updateUserPassword,
    syncNow: syncAllProjects,
    openModal: openCloudModal,
    closeModal,
    switchTab,
    showLoginView,
    showForgotView,
    showResetPasswordView,
    handleSignIn,
    handleSignUp,
    handleSendReset,
    handleSaveNewPassword,
    handleDeleteUserData,
    deleteUserData: handleDeleteUserData,
    saveConfig,
    saveUserPrice,
    deleteUserPrice,
    getCurrentUser,
    syncUserPrices,
    getState: () => ({ currentUser, syncStatus, syncMessage })
  };

})(window);
